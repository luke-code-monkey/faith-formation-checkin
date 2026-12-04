window.RosterStore = (() => {
  const SHAREPOINT_DOWNLOAD_URL = "https://resec-my.sharepoint.com/:x:/g/personal/kkleintank_res-ec_org/IQD1Axg4WHU7TKHDLpIFXBhVAZJ23bZM4LWXYJawHRU3g-E?download=1";
  const GROUP_COL_STORAGE_KEY = 'ff_group_column';
  const SHEET_STORAGE_KEY = 'ff_sheet_name';

  const STATUS_VALUES = new Set([
    'checked', 'unchecked', 'yes', 'no', 'y', 'n', 'true', 'false',
    'x', '✓', '✔', 'present', 'absent', 'ok', 'done', 'paid', 'complete', 'completed'
  ]);

  let students = [
    { firstName: "Noah", lastName: "Thomas", displayName: "Noah", gender: "Male", grade: "8", status: "Child", group: "8A", checkedIn: false, checkInTime: "" },
    { firstName: "Kiran", lastName: "Thomas", displayName: "Kiran", gender: "Male", grade: "8", status: "Child", group: "8B", checkedIn: false, checkInTime: "" }
  ];

  let lastWorkbook = null;
  let lastSourceLabel = '';
  let availableSheets = [];
  let selectedSheetName = '';
  let lastRawRows = [];
  let availableColumns = [];
  let selectedGroupCol = '';

  function getTodayKey() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `ff_attendance_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function getWalkInKey() {
    return `${getTodayKey()}_walkins`;
  }

  function getStudentKey(s) {
    const namePart = (s.firstName || s.displayName || '').trim().toLowerCase();
    return `${namePart}|${(s.lastName || '').trim().toLowerCase()}`;
  }

  function saveAttendance() {
    const map = {};
    students.forEach(s => { if (s.checkedIn) map[getStudentKey(s)] = s.checkInTime; });
    localStorage.setItem(getTodayKey(), JSON.stringify(map));
  }

  function saveWalkIns() {
    const walkIns = students.filter(s => s.isWalkIn);
    localStorage.setItem(getWalkInKey(), JSON.stringify(walkIns));
  }

  function restoreAttendance() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(getTodayKey()) || '{}'); } catch (_) {}

    let savedWalkIns = [];
    try { savedWalkIns = JSON.parse(localStorage.getItem(getWalkInKey()) || '[]'); } catch (_) {}
    savedWalkIns.forEach(w => {
      if (!students.some(s => getStudentKey(s) === getStudentKey(w))) {
        students.push({ ...w, isWalkIn: true });
      }
    });

    students.forEach(s => {
      const ts = saved[getStudentKey(s)];
      s.checkedIn = Boolean(ts);
      s.checkInTime = ts || '';
    });
  }

  function parseCSV(text) {
    const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(l => l.trim());
    if (lines.length < 2) return [];

    const splitLine = (line) => {
      const result = [];
      let cur = '', inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          result.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      result.push(cur.trim());
      return result;
    };

    const headers = splitLine(lines[0]);
    return lines.slice(1).map(line => {
      const vals = splitLine(line);
      const obj = {};
      headers.forEach((h, idx) => { obj[h] = vals[idx] || ''; });
      return obj;
    });
  }

  function normHeader(h) {
    return String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function inferGradeFromGroup(group) {
    const m = String(group || '').trim().match(/^(\d{1,2})/);
    return m ? Number(m[1]) : '';
  }

  function sheetToRowObjects(sheet) {
    const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (!grid.length) return [];

    let headerIdx = 0;
    let bestScore = -1;
    const scanLimit = Math.min(grid.length, 10);

    for (let r = 0; r < scanLimit; r++) {
      const cells = (grid[r] || []).map(c => normHeader(c));
      let score = 0;
      if (cells.some(c => c === 'first' || c === 'firstname' || c.endsWith('firstname'))) score += 3;
      if (cells.some(c => c === 'last' || c === 'lastname' || c.endsWith('lastname'))) score += 3;
      if (cells.some(c => c === 'group' || c === 'smallgroup' || c === 'smallgroupname')) score += 4;
      if (cells.some(c => c === 'nametag')) score += 2;
      if (score > bestScore) {
        bestScore = score;
        headerIdx = r;
      }
    }

    const rawHeaders = grid[headerIdx] || [];
    const headers = rawHeaders.map((h, i) => {
      const label = String(h ?? '').trim();
      return label || `Column_${i + 1}`;
    });

    const rows = [];
    for (let r = headerIdx + 1; r < grid.length; r++) {
      const rowArr = grid[r] || [];
      const hasAnyValue = rowArr.some(v => String(v ?? '').trim() !== '');
      if (!hasAnyValue) continue;
      const obj = {};
      headers.forEach((h, i) => {
        obj[h] = rowArr[i] ?? '';
      });
      rows.push(obj);
    }
    return rows;
  }

  function collectHeaders(rawRows) {
    const seen = new Set();
    const list = [];
    rawRows.forEach(row => {
      Object.keys(row).forEach(k => {
        if (!seen.has(k)) {
          seen.add(k);
          list.push(k);
        }
      });
    });
    return list;
  }

  function getSampleValues(col, rawRows, limit = 40) {
    const vals = [];
    for (let i = 0; i < rawRows.length && vals.length < limit; i++) {
      const v = String(rawRows[i][col] ?? '').trim();
      if (v) vals.push(v);
    }
    return vals;
  }

  function isStatusOrCheckboxColumn(col, rawRows) {
    const nh = normHeader(col);
    if (/(check|status|confirm|attend|paid|complete|verified|signed|waiver|form|flag|date)/.test(nh)) {
      return true;
    }
    const vals = getSampleValues(col, rawRows);
    if (vals.length === 0) return true;
    const statusHits = vals.filter(v => STATUS_VALUES.has(v.toLowerCase())).length;
    return (statusHits / vals.length) >= 0.5;
  }

  function looksLikeGroupCodeColumn(col, rawRows) {
    const vals = getSampleValues(col, rawRows);
    if (vals.length === 0) return false;
    const codeHits = vals.filter(v => /^\d{1,2}[- ]?[A-Za-z]{1,2}$/.test(v)).length;
    return (codeHits / vals.length) >= 0.4;
  }

  function detectBestSheet(wb) {
    const names = wb.SheetNames || [];
    if (names.length <= 1) return names[0] || '';

    const savedSheet = localStorage.getItem(SHEET_STORAGE_KEY);
    if (savedSheet && names.includes(savedSheet)) return savedSheet;

    const namePatterns = ['nametag', 'smallgroup', 'roster', 'checkin'];
    for (const pat of namePatterns) {
      const match = names.find(n => normHeader(n).includes(pat));
      if (match) return match;
    }

    for (const name of names) {
      const rows = sheetToRowObjects(wb.Sheets[name]);
      if (!rows.length) continue;
      const headers = collectHeaders(rows);
      const hasGroupCol = headers.some(h => {
        const nh = normHeader(h);
        return nh === 'smallgroup' || nh === 'group' || looksLikeGroupCodeColumn(h, rows);
      });
      if (hasGroupCol) return name;
    }

    return names[0];
  }

  function detectGroupColumn(headers, rawRows) {
    const savedCol = localStorage.getItem(GROUP_COL_STORAGE_KEY);
    if (savedCol && headers.includes(savedCol)) {
      return savedCol;
    }

    const candidates = headers.filter(h => {
      const nh = normHeader(h);
      if (['firstname', 'fname', 'givenname', 'first', 'lastname', 'lname', 'surname', 'familyname', 'last', 'fullname', 'studentname', 'name', 'nametag', 'email', 'phone', 'parent', 'grade', 'gender'].includes(nh)) {
        return false;
      }
      if (isStatusOrCheckboxColumn(h, rawRows)) return false;
      return true;
    });

    const codeCol = candidates.find(h => looksLikeGroupCodeColumn(h, rawRows));
    if (codeCol) return codeCol;

    const patterns = [
      'smallgroupname', 'smallgroup', 'smallgrp', 'sgname', 'sg',
      'groupname', 'group', 'grp', 'section', 'team', 'table', 'cohort', 'room', 'class'
    ];
    for (const p of patterns) {
      const exact = candidates.find(h => normHeader(h) === p);
      if (exact) return exact;
    }
    for (const p of patterns) {
      const partial = candidates.find(h => normHeader(h).includes(p));
      if (partial) return partial;
    }

    return candidates[0] || headers[0] || '';
  }

  function normalizeRows(rawRows, groupColOverride = '') {
    const headers = collectHeaders(rawRows);
    const chosenGroupCol = (groupColOverride && headers.includes(groupColOverride))
      ? groupColOverride
      : detectGroupColumn(headers, rawRows);

    availableColumns = headers;
    selectedGroupCol = chosenGroupCol;

    return rawRows.map(row => {
      const keys = Object.keys(row);
      const findCol = (patterns) => {
        for (const p of patterns) {
          const exact = keys.find(k => normHeader(k) === p);
          if (exact) return String(row[exact] ?? '').trim();
        }
        for (const p of patterns) {
          const partial = keys.find(k => normHeader(k).includes(p));
          if (partial) return String(row[partial] ?? '').trim();
        }
        return '';
      };

      let firstName = findCol(['firstname', 'first', 'fname', 'givenname']);
      let lastName = findCol(['lastname', 'last', 'lname', 'surname', 'familyname']);
      const nameTag = findCol(['nametag', 'nickname', 'preferredname']);
      const fullName = findCol(['fullname', 'studentname', 'student']);
      const gender = findCol(['gender', 'sex']);
      const grade = findCol(['grade']);
      const status = findCol(['status', 'role']);
      const group = (chosenGroupCol ? String(row[chosenGroupCol] ?? '').trim() : '') || 'Faith Formation';

      if (!firstName && !lastName && fullName) {
        const parts = fullName.split(/\s+/);
        firstName = parts[0] || '';
        lastName = parts.slice(1).join(' ');
      }

      const displayName = nameTag || firstName;
      return {
        firstName,
        lastName,
        displayName,
        gender,
        grade: grade || String(inferGradeFromGroup(group)),
        status,
        group,
        checkedIn: false,
        checkInTime: ''
      };
    }).filter(s => s.displayName || s.firstName || s.lastName);
  }

  function applyRawRows(rawRows, sourceLabel, groupColOverride = '') {
    lastRawRows = rawRows;
    const parsed = normalizeRows(rawRows, groupColOverride);
    if (parsed.length === 0) {
      throw new Error(`No student rows found in "${sourceLabel}". Check your column headers.`);
    }
    students = parsed;
    restoreAttendance();
    return students.length;
  }

  function loadSheetFromWorkbook(sheetName, groupColOverride = '') {
    if (!lastWorkbook || !lastWorkbook.Sheets[sheetName]) {
      throw new Error(`Sheet "${sheetName}" not found.`);
    }
    selectedSheetName = sheetName;
    const rawRows = sheetToRowObjects(lastWorkbook.Sheets[sheetName]);
    return applyRawRows(rawRows, `${lastSourceLabel} (${sheetName})`, groupColOverride);
  }

  function setSheet(sheetName) {
    if (!lastWorkbook || !availableSheets.includes(sheetName)) return students.length;
    localStorage.setItem(SHEET_STORAGE_KEY, sheetName);
    localStorage.removeItem(GROUP_COL_STORAGE_KEY);
    return loadSheetFromWorkbook(sheetName);
  }

  function setGroupColumn(colName) {
    if (!lastRawRows.length || !availableColumns.includes(colName)) return selectedGroupCol;
    localStorage.setItem(GROUP_COL_STORAGE_KEY, colName);
    students = normalizeRows(lastRawRows, colName);
    restoreAttendance();
    return selectedGroupCol;
  }

  function loadExcelBuffer(arrayBuffer, sourceLabel) {
    if (typeof XLSX === 'undefined') {
      throw new Error('Excel library unavailable. Check your internet connection.');
    }
    const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
    lastWorkbook = wb;
    lastSourceLabel = sourceLabel;
    availableSheets = wb.SheetNames || [];
    const bestSheet = detectBestSheet(wb);
    return loadSheetFromWorkbook(bestSheet);
  }

  function loadFile(file) {
    return new Promise((resolve, reject) => {
      const isCSV = file.name.toLowerCase().endsWith('.csv');
      const reader = new FileReader();

      reader.onerror = () => reject(new Error('Could not read the selected file.'));
      reader.onload = (evt) => {
        try {
          if (isCSV) {
            lastWorkbook = null;
            availableSheets = [];
            selectedSheetName = '';
            resolve(applyRawRows(parseCSV(evt.target.result), file.name));
          } else {
            resolve(loadExcelBuffer(evt.target.result, file.name));
          }
        } catch (err) {
          reject(err);
        }
      };

      if (isCSV) reader.readAsText(file);
      else reader.readAsArrayBuffer(file);
    });
  }

  async function loadFromSharePoint(endpoint = '/api/roster') {
    const res = await fetch(endpoint, { cache: 'no-store' });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      if (contentType.includes('application/json')) {
        const errJson = await res.json().catch(() => null);
        if (errJson && errJson.error) detail = errJson.error;
      }
      const err = new Error(detail);
      err.status = res.status;
      throw err;
    }

    if (contentType.includes('text/html')) {
      const err = new Error('SharePoint returned a sign-in page instead of the Excel file.');
      err.status = 401;
      throw err;
    }

    const buffer = await res.arrayBuffer();
    return loadExcelBuffer(buffer, 'SharePoint Excel');
  }

  function getGroups() {
    const unique = new Set(
      students
        .map(s => (s.group || '').trim())
        .filter(Boolean)
    );
    return Array.from(unique).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }

  function addWalkIn({ firstName, lastName, group }, checkInImmediately = true) {
    const visitor = {
      firstName,
      lastName,
      displayName: firstName,
      gender: '',
      grade: String(inferGradeFromGroup(group)),
      status: 'Child',
      group: group || 'Visitor',
      isWalkIn: true,
      checkedIn: Boolean(checkInImmediately),
      checkInTime: checkInImmediately
        ? new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
        : ''
    };
    students.push(visitor);
    saveWalkIns();
    saveAttendance();
    return students.length - 1;
  }

  function markCheckedIn(index) {
    const s = students[index];
    if (!s || s.checkedIn) return;
    s.checkedIn = true;
    s.checkInTime = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    saveAttendance();
  }

  function toggleCheckIn(index) {
    const s = students[index];
    if (!s) return null;
    s.checkedIn = !s.checkedIn;
    s.checkInTime = s.checkedIn ? new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    saveAttendance();
    return s;
  }

  function resetAttendance() {
    students = students.filter(s => !s.isWalkIn);
    students.forEach(s => { s.checkedIn = false; s.checkInTime = ''; });
    localStorage.removeItem(getTodayKey());
    localStorage.removeItem(getWalkInKey());
  }

  // Build a lookup set of checked-in people using BOTH firstName and displayName (e.g. Nathan & Nate)
  function buildCheckedInLookup() {
    const set = new Set();
    students.forEach(s => {
      if (!s.checkedIn) return;
      const last = (s.lastName || '').trim().toLowerCase();
      if (s.firstName) set.add(`${s.firstName.trim().toLowerCase()}|${last}`);
      if (s.displayName) set.add(`${s.displayName.trim().toLowerCase()}|${last}`);
    });
    return set;
  }

  // Exports an Excel (.xlsx) worksheet formatted identically to "Small Group Attendance":
  // Row 1: Title, Row 2: Subtitle, Row 3: First Name | Last Name | Gender | Grade | Small Group | [Current Date (m/d)]
  // Preserves exact row order & blank spacer rows when Small Group Attendance exists in the workbook.
  function exportAttendanceWorksheet() {
    if (typeof XLSX === 'undefined') {
      throw new Error('Excel library unavailable. Check your internet connection.');
    }

    const now = new Date();
    const todayDateOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const pad = (n) => String(n).padStart(2, '0');
    const dateStamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const checkedInSet = buildCheckedInLookup();

    const aoa = [];
    let markedCount = 0;

    // Look for an existing "Small Group Attendance" template tab in the loaded workbook
    const sgaSheetName = lastWorkbook
      ? (lastWorkbook.SheetNames || []).find(n => normHeader(n).includes('smallgroupattendance') || normHeader(n).includes('smallgroup'))
      : null;

    if (sgaSheetName && lastWorkbook.Sheets[sgaSheetName]) {
      const grid = XLSX.utils.sheet_to_json(lastWorkbook.Sheets[sgaSheetName], { header: 1, defval: '' });
      const titleRow = (grid[0] && String(grid[0][0] || '').trim()) || 'Ignite 2026-27';
      const subtitleRow = (grid[1] && String(grid[1][0] || '').trim()) || `Small Group Attendance (${now.getMonth() + 1}/${now.getDate()})`;

      // Find header row index
      let headerIdx = 2;
      for (let r = 0; r < Math.min(grid.length, 10); r++) {
        const cells = (grid[r] || []).map(c => normHeader(c));
        if (cells.includes('firstname') && cells.includes('lastname')) {
          headerIdx = r;
          break;
        }
      }

      const hdr = (grid[headerIdx] || []).map(c => normHeader(c));
      const iFirst = Math.max(0, hdr.indexOf('firstname'));
      const iLast = hdr.indexOf('lastname') >= 0 ? hdr.indexOf('lastname') : 1;
      const iGender = hdr.indexOf('gender') >= 0 ? hdr.indexOf('gender') : 2;
      const iGrade = hdr.indexOf('grade') >= 0 ? hdr.indexOf('grade') : 3;
      const iGroup = hdr.indexOf('smallgroup') >= 0 ? hdr.indexOf('smallgroup') : 4;

      aoa.push([titleRow, '', '', '', '', '']);
      aoa.push([subtitleRow, '', '', '', '', '']);
      aoa.push(['First Name', 'Last Name', 'Gender', 'Grade', 'Small Group', todayDateOnly]);

      // Preserve exact student rows and blank spacer rows (trim trailing blank rows)
      let lastNonEmpty = headerIdx;
      for (let r = headerIdx + 1; r < grid.length; r++) {
        const row = grid[r] || [];
        if (String(row[iFirst] ?? '').trim() || String(row[iLast] ?? '').trim()) {
          lastNonEmpty = r;
        }
      }

      for (let r = headerIdx + 1; r <= lastNonEmpty; r++) {
        const row = grid[r] || [];
        const first = String(row[iFirst] ?? '').trim();
        const last = String(row[iLast] ?? '').trim();
        if (!first && !last) {
          aoa.push(['', '', '', '', '', '']);
          continue;
        }
        const gender = String(row[iGender] ?? '').trim();
        const rawGrade = row[iGrade];
        const gradeVal = (rawGrade !== '' && rawGrade !== null && rawGrade !== undefined && !isNaN(Number(rawGrade)))
          ? Number(rawGrade)
          : String(rawGrade ?? '').trim();
        const group = String(row[iGroup] ?? '').trim();
        const isPresent = checkedInSet.has(`${first.toLowerCase()}|${last.toLowerCase()}`);
        if (isPresent) markedCount++;
        aoa.push([first, last, gender, gradeVal, group, isPresent ? 'x' : '']);
      }
    } else {
      // Build from current roster, grouped by Small Group with 2 blank spacer rows between groups
      aoa.push(['Ignite 2026-27', '', '', '', '', '']);
      aoa.push([`Small Group Attendance — ${now.getMonth() + 1}/${now.getDate()}/${now.getFullYear()}`, '', '', '', '', '']);
      aoa.push(['First Name', 'Last Name', 'Gender', 'Grade', 'Small Group', todayDateOnly]);

      const rosterChildren = students.filter(s => {
        if (s.isWalkIn) return false;
        const st = (s.status || '').toLowerCase();
        if (st && st.includes('adult')) return false;
        return true;
      });

      rosterChildren.sort((a, b) => {
        const gCmp = (a.group || '').localeCompare(b.group || '', undefined, { numeric: true });
        if (gCmp !== 0) return gCmp;
        const lCmp = (a.lastName || '').localeCompare(b.lastName || '');
        if (lCmp !== 0) return lCmp;
        return (a.firstName || '').localeCompare(b.firstName || '');
      });

      let prevGroup = null;
      rosterChildren.forEach(s => {
        if (prevGroup !== null && s.group !== prevGroup) {
          aoa.push(['', '', '', '', '', '']);
          aoa.push(['', '', '', '', '', '']);
        }
        prevGroup = s.group;
        const gradeNum = s.grade && !isNaN(Number(s.grade)) ? Number(s.grade) : (inferGradeFromGroup(s.group) || '');
        if (s.checkedIn) markedCount++;
        aoa.push([
          s.displayName || s.firstName,
          s.lastName,
          s.gender || '',
          gradeNum,
          s.group,
          s.checkedIn ? 'x' : ''
        ]);
      });
    }

    // Append any Walk-In visitors at the bottom
    const walkIns = students.filter(s => s.isWalkIn);
    if (walkIns.length > 0) {
      aoa.push(['', '', '', '', '', '']);
      aoa.push(['', '', '', '', '', '']);
      aoa.push(['Walk-In Visitors', '', '', '', '', '']);
      walkIns.forEach(w => {
        const gradeNum = w.grade && !isNaN(Number(w.grade)) ? Number(w.grade) : (inferGradeFromGroup(w.group) || '');
        if (w.checkedIn) markedCount++;
        aoa.push([w.firstName, w.lastName, w.gender || '', gradeNum, w.group || 'Visitor', w.checkedIn ? 'x' : '']);
      });
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });

    // Format cell F3 as m/d to match the Small Group Attendance date headers
    if (ws['F3']) {
      ws['F3'].z = 'm/d';
    }

    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } }
    ];

    ws['!cols'] = [
      { wch: 16 },
      { wch: 18 },
      { wch: 10 },
      { wch: 8 },
      { wch: 14 },
      { wch: 10 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Small Group Attendance');

    const filename = `Small_Group_Attendance_${dateStamp}.xlsx`;
    XLSX.writeFile(wb, filename);
    return { filename, markedCount };
  }

  function exportCSV() {
    const esc = (v) => /[",\n\r]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? '');
    const header = ['First Name', 'Last Name', 'Name Tag', 'Small Group', 'Type', 'Status', 'Check-In Time'];
    const rows = students.map(s => [
      s.firstName,
      s.lastName,
      s.displayName || s.firstName,
      s.group,
      s.isWalkIn ? 'Walk-In' : 'Roster',
      s.checkedIn ? 'Present' : 'Absent',
      s.checkInTime
    ]);
    const csv = [header, ...rows].map(r => r.map(esc).join(',')).join('\r\n');

    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const filename = `faith_formation_attendance_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv`;

    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return filename;
  }

  return {
    SHAREPOINT_DOWNLOAD_URL,
    getAll: () => students,
    getStats: () => ({ total: students.length, present: students.filter(s => s.checkedIn).length }),
    getGroups,
    getSheets: () => availableSheets,
    getSelectedSheet: () => selectedSheetName,
    setSheet,
    getColumns: () => availableColumns,
    getSelectedGroupColumn: () => selectedGroupCol,
    setGroupColumn,
    restoreAttendance,
    loadFile,
    loadFromSharePoint,
    addWalkIn,
    markCheckedIn,
    toggleCheckIn,
    resetAttendance,
    exportAttendanceWorksheet,
    exportCSV
  };
})();
