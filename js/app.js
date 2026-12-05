(() => {
  let showCheckedInOnly = false;
  let walkInUI = null;

  const els = {
    btnConnect: document.getElementById('btnConnect'),
    btnSyncSharePoint: document.getElementById('btnSyncSharePoint'),
    btnLoadRoster: document.getElementById('btnLoadRoster'),
    fileInput: document.getElementById('fileInput'),
    sizeSelect: document.getElementById('sizeSelect'),
    fontSelect: document.getElementById('fontSelect'),
    fontScaleSelect: document.getElementById('fontScaleSelect'),
    sheetChip: document.getElementById('sheetChip'),
    sheetSelect: document.getElementById('sheetSelect'),
    groupColChip: document.getElementById('groupColChip'),
    groupColSelect: document.getElementById('groupColSelect'),
    adventSelect: document.getElementById('adventSelect'),
    headerToggle: document.getElementById('headerToggle'),
    customSizeBar: document.getElementById('customSizeBar'),
    customW: document.getElementById('customW'),
    customH: document.getElementById('customH'),
    customLand: document.getElementById('customLand'),
    btnViewCheckedIn: document.getElementById('btnViewCheckedIn'),
    btnExportXLSX: document.getElementById('btnExportXLSX'),
    btnExportCSV: document.getElementById('btnExportCSV'),
    btnResetAttendance: document.getElementById('btnResetAttendance'),
    searchInput: document.getElementById('searchInput'),
    groupFilter: document.getElementById('groupFilter'),
    clearBtn: document.getElementById('clearBtn'),
    studentGrid: document.getElementById('studentGrid'),
    labelCanvas: document.getElementById('labelCanvas'),
    logBar: document.getElementById('logBar'),
    rosterBadge: document.getElementById('rosterBadge'),
    rosterText: document.getElementById('rosterText'),
    statusBadge: document.getElementById('statusBadge'),
    statusText: document.getElementById('statusText'),
    attendanceText: document.getElementById('attendanceText'),
    attendanceSummary: document.getElementById('attendanceSummary')
  };

  function setLog(msg) {
    els.logBar.innerText = 'Status: ' + msg;
    console.log('[CheckIn]', msg);
  }

  function getRenderOptions() {
    const preset = LabelRenderer.getPreset(els.sizeSelect.value, {
      widthMm: els.customW.value,
      heightMm: els.customH.value,
      landscape: els.customLand.checked
    });
    return {
      preset,
      fontFamily: els.fontSelect.value,
      fontScale: Number(els.fontScaleSelect.value) || 1,
      adventCandles: Number(els.adventSelect.value) || 0,
      showHeader: els.headerToggle.checked
    };
  }

  async function ensureSelectedFontLoaded() {
    if (!document.fonts || !document.fonts.load) return;
    try {
      await document.fonts.load(`700 36px ${els.fontSelect.value}`);
    } catch (_) {
      // Fallback to system font if offline
    }
  }

  function updateAttendanceUI() {
    const { total, present } = RosterStore.getStats();
    els.attendanceText.innerText = `Checked In: ${present} / ${total}`;
    els.attendanceSummary.innerText = `Session Attendance: ${present} present, ${total - present} not yet checked in`;
    els.btnViewCheckedIn.innerText = showCheckedInOnly
      ? `✅ Showing Checked-In (${present})`
      : `✅ View Checked-In (${present})`;
    els.btnViewCheckedIn.classList.toggle('active', showCheckedInOnly);
  }

  function refreshSheetSelector() {
    const sheets = RosterStore.getSheets();
    const selected = RosterStore.getSelectedSheet();

    if (sheets.length <= 1) {
      els.sheetChip.style.display = 'none';
      return;
    }

    els.sheetSelect.innerHTML = '';
    sheets.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.innerText = name;
      els.sheetSelect.appendChild(opt);
    });

    if (selected && sheets.includes(selected)) {
      els.sheetSelect.value = selected;
    }
    els.sheetChip.style.display = 'inline-flex';
  }

  function refreshColumnSelector() {
    const cols = RosterStore.getColumns();
    const selected = RosterStore.getSelectedGroupColumn();

    if (!cols.length) {
      els.groupColChip.style.display = 'none';
      return;
    }

    els.groupColSelect.innerHTML = '';
    cols.forEach(col => {
      const opt = document.createElement('option');
      opt.value = col;
      opt.innerText = col;
      els.groupColSelect.appendChild(opt);
    });

    if (selected && cols.includes(selected)) {
      els.groupColSelect.value = selected;
    }
    els.groupColChip.style.display = 'inline-flex';
  }

  function refreshGroupFilter() {
    const current = els.groupFilter.value;
    els.groupFilter.innerHTML = '<option value="">All Small Groups</option>';

    RosterStore.getGroups().forEach(group => {
      const opt = document.createElement('option');
      opt.value = group;
      opt.innerText = group;
      els.groupFilter.appendChild(opt);
    });

    if (Array.from(els.groupFilter.options).some(o => o.value === current)) {
      els.groupFilter.value = current;
    }
  }

  function setPrinterStatus(connected, label = '') {
    els.statusBadge.className = connected ? 'status-badge connected' : 'status-badge disconnected';
    els.statusText.innerText = connected ? (label || 'Printer Connected') : 'Printer Disconnected';
  }

  function renderStudents() {
    const q = els.searchInput.value.toLowerCase().trim();
    const selectedGroup = els.groupFilter.value;
    const all = RosterStore.getAll();
    els.studentGrid.innerHTML = '';

    if (!showCheckedInOnly && !q && !selectedGroup) {
      els.studentGrid.innerHTML = '<div class="empty-state">Start typing a student\'s first name or pick a small group above to check in...</div>';
      return;
    }

    const matches = all.filter(s => {
      if (showCheckedInOnly && !s.checkedIn) return false;
      if (selectedGroup && s.group !== selectedGroup) return false;
      if (q) {
        const firstMatch = (s.firstName || '').toLowerCase().startsWith(q);
        const tagMatch = (s.displayName || '').toLowerCase().startsWith(q);
        const lastMatch = (s.lastName || '').toLowerCase().startsWith(q);
        if (!firstMatch && !tagMatch && !lastMatch) return false;
      }
      return true;
    });

    if (!matches.length) {
      els.studentGrid.innerHTML = '<div class="empty-state">No matching students found for this filter.</div>';
      return;
    }

    const renderOpts = getRenderOptions();

    matches.forEach(s => {
      const idx = all.indexOf(s);
      const card = document.createElement('div');
      card.className = s.checkedIn ? 'card checked-in' : 'card';

      const statusRow = document.createElement('div');
      statusRow.className = 'card-status';
      const walkInBadge = s.isWalkIn ? '<span class="walkin-tag">Walk-In</span>' : '';
      statusRow.innerHTML = s.checkedIn
        ? `<span class="checkin-pill">✓ Checked In at ${s.checkInTime}</span>${walkInBadge}`
        : `<span class="checkin-pill pending">Not Checked In</span>${walkInBadge}`;

      const preview = document.createElement('canvas');
      preview.className = 'preview-canvas';
      LabelRenderer.drawLabel(preview, s, renderOpts);

      const actions = document.createElement('div');
      actions.className = 'card-actions';

      const printBtn = document.createElement('button');
      printBtn.className = s.checkedIn ? 'btn btn-print reprint' : 'btn btn-print';
      printBtn.innerText = s.checkedIn ? '🖨️ Reprint Name Tag' : '🖨️ Print & Check In';
      printBtn.onclick = () => handlePrint(idx, printBtn);

      const toggleBtn = document.createElement('button');
      toggleBtn.className = 'btn btn-checkin-toggle';
      toggleBtn.innerText = s.checkedIn ? 'Undo' : '✓ Only';
      toggleBtn.onclick = () => {
        const updated = RosterStore.toggleCheckIn(idx);
        if (updated) {
          const nm = `${updated.displayName || updated.firstName} ${updated.lastName}`.trim();
          setLog(updated.checkedIn ? `Marked ${nm} checked in.` : `Removed check-in for ${nm}.`);
          updateAttendanceUI();
          renderStudents();
        }
      };

      actions.append(printBtn, toggleBtn);
      card.append(statusRow, preview, actions);
      els.studentGrid.appendChild(card);
    });
  }

  async function handlePrint(index, btn) {
    const student = RosterStore.getAll()[index];
    if (!student) return;

    await ensureSelectedFontLoaded();
    const opts = getRenderOptions();
    LabelRenderer.drawLabel(els.labelCanvas, student, opts);

    btn.disabled = true;
    btn.innerText = '⏳ Printing...';

    const fullName = `${student.displayName || student.firstName} ${student.lastName}`.trim();
    const ok = await PrinterService.printCanvas(els.labelCanvas, opts.preset, fullName, setLog);

    if (ok) {
      RosterStore.markCheckedIn(index);
      updateAttendanceUI();
      renderStudents();
    } else {
      btn.disabled = false;
      btn.innerText = student.checkedIn ? '🖨️ Reprint Name Tag' : '🖨️ Print & Check In';
    }
  }

  function refreshAllAfterRosterLoad(sourceText, count) {
    const sheetUsed = RosterStore.getSelectedSheet();
    const colUsed = RosterStore.getSelectedGroupColumn();
    const sheetSuffix = sheetUsed ? ` [${sheetUsed}]` : '';
    els.rosterBadge.className = 'status-badge roster-loaded';
    els.rosterText.innerText = `Roster: ${sourceText}${sheetSuffix} (${count} ${count === 1 ? 'person' : 'people'})`;
    setLog(`Loaded ${count} entries from ${sourceText}${sheetSuffix} (Group column: "${colUsed}").`);
    refreshSheetSelector();
    refreshColumnSelector();
    refreshGroupFilter();
    if (walkInUI) walkInUI.refreshGroups();
    updateAttendanceUI();
    renderStudents();
  }

  async function syncFromSharePoint(silent = false) {
    els.btnSyncSharePoint.disabled = true;
    els.btnSyncSharePoint.innerText = '⏳ Syncing...';
    setLog('Fetching latest roster from SharePoint...');

    try {
      const count = await RosterStore.loadFromSharePoint('/api/roster');
      refreshAllAfterRosterLoad('SharePoint Excel', count);
    } catch (err) {
      setLog('SharePoint sync unavailable: ' + err.message);
      if (!silent) {
        const openDownload = confirm(
          `Could not auto-sync from SharePoint (${err.message}).\n\n` +
          `This happens if you opened index.html directly without the server proxy, or if SharePoint requires a login.\n\n` +
          `Click OK to download the Excel file directly from SharePoint, then load it with "Load Local File".`
        );
        if (openDownload) {
          window.open(RosterStore.SHAREPOINT_DOWNLOAD_URL, '_blank');
        }
      }
    } finally {
      els.btnSyncSharePoint.disabled = false;
      els.btnSyncSharePoint.innerText = '☁️ Sync SharePoint Roster';
    }
  }

  function loadSettings() {
    const font = localStorage.getItem('ff_label_font');
    const scale = localStorage.getItem('ff_label_font_scale');
    const size = localStorage.getItem('ff_label_size');
    const advent = localStorage.getItem('ff_advent_candles');
    const header = localStorage.getItem('ff_show_header');

    if (font && Array.from(els.fontSelect.options).some(o => o.value === font)) els.fontSelect.value = font;
    if (scale && Array.from(els.fontScaleSelect.options).some(o => o.value === scale)) els.fontScaleSelect.value = scale;
    if (size && (LabelRenderer.PRESETS[size] || size === 'custom')) els.sizeSelect.value = size;
    if (advent !== null && Array.from(els.adventSelect.options).some(o => o.value === advent)) els.adventSelect.value = advent;
    if (header !== null) els.headerToggle.checked = header === 'true';
    els.customSizeBar.classList.toggle('visible', els.sizeSelect.value === 'custom');
  }

  async function onSettingsChange() {
    els.customSizeBar.classList.toggle('visible', els.sizeSelect.value === 'custom');
    localStorage.setItem('ff_label_font', els.fontSelect.value);
    localStorage.setItem('ff_label_font_scale', els.fontScaleSelect.value);
    localStorage.setItem('ff_label_size', els.sizeSelect.value);
    localStorage.setItem('ff_advent_candles', els.adventSelect.value);
    localStorage.setItem('ff_show_header', els.headerToggle.checked);
    await ensureSelectedFontLoaded();
    renderStudents();
    if (walkInUI) walkInUI.refreshPreview();
  }

  // --- Event Listeners ---
  els.btnConnect.onclick = async () => {
    els.btnConnect.disabled = true;
    try {
      const taskType = await PrinterService.connect({
        onDisconnect: () => { setPrinterStatus(false); setLog('Printer disconnected.'); },
        onLog: setLog
      });
      setPrinterStatus(true, `Connected (${taskType})`);
    } catch (err) {
      setPrinterStatus(false);
      setLog('Connection error: ' + err.message);
      alert('Bluetooth Connection Failed: ' + err.message);
    } finally {
      els.btnConnect.disabled = false;
    }
  };

  els.btnSyncSharePoint.onclick = () => syncFromSharePoint(false);

  els.btnLoadRoster.onclick = () => els.fileInput.click();
  els.fileInput.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const count = await RosterStore.loadFile(file);
      refreshAllAfterRosterLoad(file.name, count);
    } catch (err) {
      alert(err.message);
    } finally {
      e.target.value = '';
    }
  };

  els.sheetSelect.onchange = () => {
    try {
      const count = RosterStore.setSheet(els.sheetSelect.value);
      refreshAllAfterRosterLoad('Excel', count);
    } catch (err) {
      alert(err.message);
    }
  };

  els.groupColSelect.onchange = () => {
    const chosen = RosterStore.setGroupColumn(els.groupColSelect.value);
    setLog(`Label group column switched to "${chosen}".`);
    refreshGroupFilter();
    if (walkInUI) walkInUI.refreshGroups();
    updateAttendanceUI();
    renderStudents();
  };

  [els.sizeSelect, els.fontSelect, els.fontScaleSelect, els.adventSelect, els.headerToggle, els.customW, els.customH, els.customLand]
    .forEach(el => el.addEventListener('change', onSettingsChange));
  [els.customW, els.customH].forEach(el => el.addEventListener('input', onSettingsChange));

  els.searchInput.oninput = () => {
    els.clearBtn.style.display = els.searchInput.value ? 'block' : 'none';
    renderStudents();
  };

  els.groupFilter.onchange = renderStudents;

  els.clearBtn.onclick = () => {
    els.searchInput.value = '';
    els.clearBtn.style.display = 'none';
    renderStudents();
  };

  els.btnViewCheckedIn.onclick = () => {
    showCheckedInOnly = !showCheckedInOnly;
    updateAttendanceUI();
    renderStudents();
  };

  els.btnExportXLSX.onclick = () => {
    if (!RosterStore.getAll().length) return alert('No students loaded to export.');
    try {
      const { filename, markedCount } = RosterStore.exportAttendanceWorksheet();
      setLog(`Exported ${filename} (${markedCount} marked "x" for today's date).`);
    } catch (err) {
      alert('Export Error: ' + err.message);
    }
  };

  els.btnExportCSV.onclick = () => {
    if (!RosterStore.getAll().length) return alert('No students loaded to export.');
    const filename = RosterStore.exportCSV();
    const { total, present } = RosterStore.getStats();
    setLog(`Exported ${filename} (${present} present / ${total} total).`);
  };

  els.btnResetAttendance.onclick = () => {
    const { present } = RosterStore.getStats();
    if (!present) return setLog('Attendance is already at 0.');
    if (!confirm(`Clear check-in status for all ${present} checked-in student(s)?`)) return;
    RosterStore.resetAttendance();
    showCheckedInOnly = false;
    refreshGroupFilter();
    if (walkInUI) walkInUI.refreshGroups();
    updateAttendanceUI();
    renderStudents();
    setLog('Session attendance cleared.');
  };

  // --- Init ---
  loadSettings();
  RosterStore.restoreAttendance();
  walkInUI = WalkInForm.init({
    getRenderOptions,
    onLog: setLog,
    onRosterChanged: () => {
      refreshGroupFilter();
      if (walkInUI) walkInUI.refreshGroups();
      updateAttendanceUI();
      renderStudents();
    },
    onPrintStudent: async (index) => {
      await ensureSelectedFontLoaded();
      const student = RosterStore.getAll()[index];
      const opts = getRenderOptions();
      LabelRenderer.drawLabel(els.labelCanvas, student, opts);
      const fullName = `${student.displayName || student.firstName} ${student.lastName}`.trim();
      const ok = await PrinterService.printCanvas(els.labelCanvas, opts.preset, fullName, setLog);
      if (ok) {
        RosterStore.markCheckedIn(index);
        updateAttendanceUI();
        renderStudents();
      }
      return ok;
    }
  });
  refreshGroupFilter();
  updateAttendanceUI();
  renderStudents();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      renderStudents();
      if (walkInUI) walkInUI.refreshPreview();
    });
  }

  // Auto-sync from SharePoint if running on Cloudflare Pages or local server.py
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    syncFromSharePoint(true);
  }
})();
