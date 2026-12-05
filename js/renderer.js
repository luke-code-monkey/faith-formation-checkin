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

  function drawAdventWreath(ctx, x, y, boxW, boxH, litCount) {
    const size = Math.min(boxW, boxH);
    const cx = x + boxW / 2;
    const cy = y + boxH / 2;
    const s = size / 100; // normalized 100x100 coordinate space

    ctx.save();
    ctx.translate(cx - 50 * s, cy - 50 * s);
    ctx.scale(s, s);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // --- Evergreen Wreath Base (perspective oval ring) ---
    const wx = 50;
    const wy = 74;
    const rx = 40;
    const ry = 16;

    // Outer evergreen scallops/tufts for unmistakable wreath texture in 1-bit B&W
    ctx.fillStyle = '#000000';
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const lx = wx + Math.cos(ang) * (rx - 2);
      const ly = wy + Math.sin(ang) * (ry - 1);
      ctx.beginPath();
      ctx.arc(lx, ly, 7.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Solid outer ellipse + white inner hole to form the wreath ring
    ctx.beginPath();
    ctx.ellipse(wx, wy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(wx, wy, rx * 0.56, ry * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();

    // Small white holly berries around the front of the wreath
    const berries = [[22, 81], [38, 86], [62, 86], [78, 81]];
    berries.forEach(([bx, by]) => {
      ctx.beginPath();
      ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // --- 4 Advent Candles (drawn back-to-front) ---
    // Positions: [centerX, baseY, height]
    const candles = [
      { x: 26, baseY: 69, h: 32 }, // Candle 1 (left)
      { x: 42, baseY: 75, h: 35 }, // Candle 2 (center-left)
      { x: 58, baseY: 75, h: 35 }, // Candle 3 (center-right)
      { x: 74, baseY: 69, h: 32 }  // Candle 4 (right)
    ];

    const cw = 10.5;
    candles.forEach((c, idx) => {
      const topY = c.baseY - c.h;
      const isLit = idx < litCount;

      // Candle body (white with crisp black border)
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.rect(c.x - cw / 2, topY, cw, c.h);
      ctx.fill();
      ctx.stroke();

      // Wick
      ctx.beginPath();
      ctx.moveTo(c.x, topY);
      ctx.lineTo(c.x, topY - 4);
      ctx.stroke();

      if (isLit) {
        // Bold teardrop flame (black outer + white inner core)
        const fy = topY - 5;
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.moveTo(c.x, fy - 16);
        ctx.bezierCurveTo(c.x + 8, fy - 6, c.x + 7, fy + 1, c.x, fy + 1);
        ctx.bezierCurveTo(c.x - 7, fy + 1, c.x - 8, fy - 6, c.x, fy - 16);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(c.x, fy - 10);
        ctx.bezierCurveTo(c.x + 3.2, fy - 4.5, c.x + 2.8, fy - 0.5, c.x, fy - 0.5);
        ctx.bezierCurveTo(c.x - 2.8, fy - 0.5, c.x - 3.2, fy - 4.5, c.x, fy - 10);
        ctx.closePath();
        ctx.fill();

        // Subtle glow rays around lit flame
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.8;
        const rays = [
          [-7, -14, -10, -17],
          [7, -14, 10, -17],
          [0, -19, 0, -23]
        ];
        rays.forEach(([x1, y1, x2, y2]) => {
          ctx.beginPath();
          ctx.moveTo(c.x + x1, fy + y1);
          ctx.lineTo(c.x + x2, fy + y2);
          ctx.stroke();
        });
      }
    });

    ctx.restore();
  }

  function drawLabel(canvas, student, options) {
    const { preset, fontFamily, showHeader, fontScale = 1, adventCandles = 0 } = options;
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
    const candles = Math.max(0, Math.min(4, Number(adventCandles) || 0));

    let textCenterX = W / 2;
    let textMaxW = W - padX * 2;

    if (candles > 0) {
      const iconW = Math.round(Math.min(nameAreaH * 0.96, W * 0.30));
      const iconX = padX;
      const iconGap = preset.small ? 6 : 12;
      drawAdventWreath(ctx, iconX, topBound + 2, iconW, nameAreaH - 4, candles);
      const textLeft = iconX + iconW + iconGap;
      const textRight = W - padX;
      textMaxW = Math.max(80, textRight - textLeft);
      textCenterX = textLeft + textMaxW / 2;
    }

    ctx.fillStyle = '#000000';

    if (primaryName && last) {
      fitFont(ctx, primaryName, nameAreaH * 0.66 * scale, 18, textMaxW, fontFamily);
      ctx.fillText(primaryName, textCenterX, topBound + nameAreaH * 0.36);
      fitFont(ctx, last, nameAreaH * 0.32 * scale, 14, textMaxW, fontFamily);
      ctx.fillText(last, textCenterX, topBound + nameAreaH * 0.78);
    } else {
      const single = primaryName || last;
      fitFont(ctx, single, nameAreaH * 0.76 * scale, 20, textMaxW, fontFamily);
      ctx.fillText(single, textCenterX, topBound + nameAreaH * 0.50);
    }
  }

  return { PRESETS, getPreset, drawLabel };
})();
