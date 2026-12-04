window.WalkInForm = (() => {
  let config = {};

  function init(options) {
    config = options;

    const btnToggle = document.getElementById('btnWalkIn');
    const panel = document.getElementById('walkInPanel');
    const firstEl = document.getElementById('walkInFirst');
    const lastEl = document.getElementById('walkInLast');
    const groupEl = document.getElementById('walkInGroup');
    const groupListEl = document.getElementById('groupSuggestions');
    const previewCanvas = document.getElementById('walkInPreview');
    const btnAddPrint = document.getElementById('btnWalkInPrint');
    const btnAddOnly = document.getElementById('btnWalkInAdd');
    const btnCancel = document.getElementById('btnWalkInCancel');

    function getFormStudent() {
      return {
        firstName: firstEl.value.trim(),
        lastName: lastEl.value.trim(),
        displayName: firstEl.value.trim(),
        group: groupEl.value.trim() || 'Visitor'
      };
    }

    function refreshGroups() {
      if (!groupListEl) return;
      groupListEl.innerHTML = '';
      RosterStore.getGroups().forEach(group => {
        const opt = document.createElement('option');
        opt.value = group;
        groupListEl.appendChild(opt);
      });
    }

    function updatePreview() {
      const s = getFormStudent();
      const previewData = {
        firstName: s.firstName || 'Visitor',
        displayName: s.firstName || 'Visitor',
        lastName: s.lastName,
        group: s.group
      };
      LabelRenderer.drawLabel(previewCanvas, previewData, config.getRenderOptions());
    }

    function resetForm() {
      firstEl.value = '';
      lastEl.value = '';
      groupEl.value = '';
      updatePreview();
    }

    function closePanel() {
      panel.classList.remove('visible');
      btnToggle.classList.remove('active');
    }

    btnToggle.onclick = () => {
      const isOpen = panel.classList.toggle('visible');
      btnToggle.classList.toggle('active', isOpen);
      if (isOpen) {
        refreshGroups();
        updatePreview();
        firstEl.focus();
      }
    };

    btnCancel.onclick = () => {
      resetForm();
      closePanel();
    };

    [firstEl, lastEl, groupEl].forEach(el => el.addEventListener('input', updatePreview));

    async function submit(shouldPrint) {
      const data = getFormStudent();
      if (!data.firstName && !data.lastName) {
        alert('Please enter at least a first or last name for the visitor.');
        firstEl.focus();
        return;
      }

      const index = RosterStore.addWalkIn(data, !shouldPrint);
      config.onRosterChanged();

      if (shouldPrint) {
        btnAddPrint.disabled = true;
        btnAddPrint.innerText = '⏳ Printing...';
        try {
          const ok = await config.onPrintStudent(index);
          if (ok) {
            resetForm();
            closePanel();
          }
        } finally {
          btnAddPrint.disabled = false;
          btnAddPrint.innerText = '🖨️ Add, Print & Check In';
        }
      } else {
        config.onLog(`Added walk-in visitor ${data.firstName} ${data.lastName} (checked in).`);
        resetForm();
        closePanel();
      }
    }

    btnAddPrint.onclick = () => submit(true);
    btnAddOnly.onclick = () => submit(false);

    refreshGroups();

    return {
      refreshPreview: () => { if (panel.classList.contains('visible')) updatePreview(); },
      refreshGroups
    };
  }

  return { init };
})();
