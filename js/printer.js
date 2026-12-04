window.PrinterService = (() => {
  let client = null;
  let isPrinting = false;

  function isConnected() {
    return Boolean(client && client.isConnected());
  }

  async function connect({ onDisconnect, onLog }) {
    if (typeof niimbluelib === 'undefined') {
      throw new Error('NiimBlueLib failed to load. Check your internet connection.');
    }

    if (isConnected()) await client.disconnect();

    client = new niimbluelib.NiimbotBluetoothClient();
    client.on('disconnect', () => {
      if (onDisconnect) onDisconnect();
    });

    onLog('Opening Bluetooth device picker...');
    await client.connect();

    const taskType = client.getPrintTaskType() || 'B1';
    onLog(`Connected successfully. Protocol task: ${taskType}`);
    return taskType;
  }

  async function printCanvas(canvas, preset, labelName, onLog) {
    if (!isConnected()) {
      alert('Printer is not connected yet. Click "Connect NIIMBOT B1" first.');
      return false;
    }
    if (isPrinting) return false;
    isPrinting = true;

    const taskType = client.getPrintTaskType() || 'B1';
    onLog(`Encoding ${preset.name} label for ${labelName}...`);

    const encoded = niimbluelib.ImageEncoder.encodeCanvas(
      canvas,
      niimbluelib.PageColorType.SingleColor,
      preset.direction
    );

    const printTask = client.protocol.newPrintTask(taskType, {
      totalPages: 1,
      density: 4,
      labelType: 1
    });

    let printedOk = false;
    try {
      onLog(`Initializing print job for ${labelName}...`);
      await printTask.printInit();

      onLog('Sending label data to printer...');
      await printTask.printPage(encoded, 1);

      onLog('Waiting for printer to finish...');
      await printTask.waitForFinished();

      printedOk = true;
      onLog(`Printed ${preset.name} name tag & checked in ${labelName}!`);
    } catch (err) {
      onLog('Print failed: ' + err.message);
      alert('Print Error: ' + err.message);
    } finally {
      try { await printTask.printEnd(); } catch (e) { console.warn(e); }
      isPrinting = false;
    }

    return printedOk;
  }

  return { isConnected, connect, printCanvas };
})();
