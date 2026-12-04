window.LabelRenderer = (() => {
  const PRESETS = {
    '50x30':      { width: 384, height: 240, direction: 'top',  small: true,  name: '50×30 mm' },
    '40x30':      { width: 320, height: 240, direction: 'top',  small: true,  name: '40×30 mm' },
    '40x20':      { width: 320, height: 160, direction: 'top',  small: true,  name: '40×20 mm' },
    '30x20':      { width: 240, height: 160, direction: 'top',  small: true,  name: '30×20 mm' },
    '50x50':      { width: 384, height: 400, direction: 'top',  small: false, name: '50×50 mm' },
    '50x70-land': { width: 560, height: 384, direction: 'left', small: false, name: '50×70 mm Landscape' },
    '50x80-land': { width: 640, height: 384, direction: 'left', small: false, name: '50×80 mm Landscape' }
  };

  function getPreset(sizeKey, custom = {}) {
    if (sizeKey === 'custom') {
      const wMm = Math.max(20, Math.min(100, Number(custom.widthMm) || 40));
      const hMm = Math.max(12, Math.min(100, Number(custom.heightMm) || 20));
      const land = Boolean(custom.landscape);
      const round8 = (mm) => Math.max(96, Math.round(mm) * 8);

      let width = round8(wMm);
      let height = round8(hMm);
      if (land) height = Math.min(384, height);
      else width = Math.min(384, width);

      return {
        width,
        height,
        direction: land ? 'left' : 'top',
        small: height <= 240,
        name: `${wMm}×${hMm} mm${land ? ' Landscape' : ''}`
      };
    }
    return PRESETS[sizeKey] || PRESETS['50x30'];
  }

  function fillRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
  }

  function fitFont(ctx, text, maxPx, minPx, maxWidth, fontFamily) {
    let size = Math.max(minPx, Math.round(maxPx));
    ctx.font = `700 ${size}px ${fontFamily}`;
    while (ctx.measureText(text).width > maxWidth && size > minPx) {
      size -= 2;
      ctx.font = `700 ${size}px ${fontFamily}`;
    }
  }

  function drawLabel(canvas, student, options) {
    const { preset, fontFamily, showHeader, fontScale = 1 } = options;
    const scale = Number(fontScale) || 1;

    canvas.width = preset.width;
    canvas.height = preset.height;

    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const padX = preset.small ? 6 : Math.round(W * 0.03);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let topBound = preset.small ? 4 : Math.round(H * 0.03);

    if (showHeader) {
      const headerH = Math.round(H * 0.14);
      if (preset.small) {
        ctx.fillStyle = '#000000';
        fitFont(ctx, 'FAITH FORMATION', headerH * 0.85, 12, W - padX * 2, fontFamily);
        ctx.fillText('FAITH FORMATION', W / 2, topBound + headerH / 2);
        ctx.fillRect(padX, topBound + headerH + 2, W - padX * 2, 2);
        topBound += headerH + 6;
      } else {
        ctx.fillStyle = '#000000';
        fillRoundedRect(ctx, padX, topBound, W - padX * 2, headerH, 8);
        ctx.fillStyle = '#FFFFFF';
        fitFont(ctx, 'FAITH FORMATION', headerH * 0.65, 14, W - padX * 4, fontFamily);
        ctx.fillText('FAITH FORMATION', W / 2, topBound + headerH / 2 + 1);
        topBound += headerH + Math.round(H * 0.03);
      }
    }

    const groupText = (student.group || 'Faith Formation').trim();
    let nameAreaBottom;

    if (preset.small) {
      const footerH = Math.round(H * 0.24);
      const dividerY = H - footerH - 4;
      ctx.fillStyle = '#000000';
      ctx.fillRect(padX, dividerY, W - padX * 2, 2);
      fitFont(ctx, groupText, footerH * 0.82 * Math.min(scale, 1.05), 14, W - padX * 2, fontFamily);
      ctx.fillText(groupText, W / 2, dividerY + 4 + footerH / 2);
      nameAreaBottom = dividerY - 2;
    } else {
      const pillH = Math.round(H * 0.24);
      const pillY = H - pillH - Math.round(H * 0.03);
      ctx.fillStyle = '#000000';
      fillRoundedRect(ctx, padX, pillY, W - padX * 2, pillH, 12);
      ctx.fillStyle = '#FFFFFF';
      fitFont(ctx, groupText, pillH * 0.68 * Math.min(scale, 1.05), 18, W - padX * 4, fontFamily);
      ctx.fillText(groupText, W / 2, pillY + pillH / 2 + 1);
      nameAreaBottom = pillY;
    }

    const nameAreaH = nameAreaBottom - topBound;
    const primaryName = (student.displayName || student.firstName || '').trim();
    const last = (student.lastName || '').trim();
    ctx.fillStyle = '#000000';

    if (primaryName && last) {
      fitFont(ctx, primaryName, nameAreaH * 0.66 * scale, 20, W - padX * 2, fontFamily);
      ctx.fillText(primaryName, W / 2, topBound + nameAreaH * 0.36);
      fitFont(ctx, last, nameAreaH * 0.32 * scale, 14, W - padX * 2, fontFamily);
      ctx.fillText(last, W / 2, topBound + nameAreaH * 0.78);
    } else {
      const single = primaryName || last;
      fitFont(ctx, single, nameAreaH * 0.76 * scale, 22, W - padX * 2, fontFamily);
      ctx.fillText(single, W / 2, topBound + nameAreaH * 0.50);
    }
  }

  return { PRESETS, getPreset, drawLabel };
})();
