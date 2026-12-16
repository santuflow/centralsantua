(() => {
  const CFG = window.MarketConfig;

  class MarketRenderer {
    constructor(canvas, minimapCanvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.mmCanvas = minimapCanvas;
      this.mmCtx = minimapCanvas.getContext('2d');
    }

    resize() {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    }

    worldToScreen(wx, wy, camX, camY) {
      const s = CFG.scaleMetersToPx;
      return {
        x: (wx - camX) * s + this.canvas.width / 2,
        y: (wy - camY) * s + this.canvas.height / 2
      };
    }

    screenToWorld(sx, sy, camX, camY) {
      const s = CFG.scaleMetersToPx;
      return {
        x: (sx - this.canvas.width / 2) / s + camX,
        y: (sy - this.canvas.height / 2) / s + camY
      };
    }

    render(state) {
      const { mapData, player, buildMode, previewPos, previewValid, targetMarker } = state;
      const ctx = this.ctx;
      const s = CFG.scaleMetersToPx;

      ctx.fillStyle = CFG.colors.ground;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

      // 1. Plazas / espacios verdes
      for (const park of mapData.parks) {
        if (!park.points.length) continue;
        ctx.beginPath();
        park.points.forEach((pt, idx) => {
          const sp = this.worldToScreen(pt.x, pt.y, player.x, player.y);
          if (idx === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.closePath();
        ctx.fillStyle = CFG.colors.parkFill;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = CFG.colors.parkBorder;
        ctx.stroke();
      }

      // 2. Calles / asfalto (SIN nombres de calles en la vista principal para mantener visión limpia)
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Borde / vereda de calle
      ctx.strokeStyle = CFG.colors.roadEdge;
      ctx.lineWidth = (CFG.roadHalfWidthMeters * 2 + 3.2) * s;
      for (const road of mapData.roads) {
        ctx.beginPath();
        road.points.forEach((pt, idx) => {
          const sp = this.worldToScreen(pt.x, pt.y, player.x, player.y);
          if (idx === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.stroke();
      }

      // Asfalto
      ctx.strokeStyle = CFG.colors.roadAsphalt;
      ctx.lineWidth = CFG.roadHalfWidthMeters * 2 * s;
      for (const road of mapData.roads) {
        ctx.beginPath();
        road.points.forEach((pt, idx) => {
          const sp = this.worldToScreen(pt.x, pt.y, player.x, player.y);
          if (idx === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.stroke();
      }

      // Línea central punteada suave
      ctx.save();
      ctx.setLineDash([8, 10]);
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.25)';
      ctx.lineWidth = 1.5;
      for (const road of mapData.roads) {
        ctx.beginPath();
        road.points.forEach((pt, idx) => {
          const sp = this.worldToScreen(pt.x, pt.y, player.x, player.y);
          if (idx === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.stroke();
      }
      ctx.restore();

      // 3. Árboles
      for (const t of mapData.trees) {
        const sp = this.worldToScreen(t.x, t.y, player.x, player.y);
        if (sp.x < -40 || sp.x > this.canvas.width + 40 || sp.y < -40 || sp.y > this.canvas.height + 40) continue;

        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.arc(sp.x + 3, sp.y + 5, t.r * s * 0.42, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = CFG.colors.treeCrown;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, t.r * s * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Tiendas, casas y puntos de venta aprobados
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const b of mapData.buildings) {
        if (b.status !== 'aprobado') continue;
        const sp = this.worldToScreen(b.x, b.y, player.x, player.y);
        const bw = 26 * s;
        const bh = 20 * s;

        ctx.fillStyle = b.type === 'feria' ? '#d97706' : b.type === 'tienda' ? '#2563eb' : '#475569';
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.fillRect(sp.x - bw / 2, sp.y - bh / 2, bw, bh);
        ctx.strokeRect(sp.x - bw / 2, sp.y - bh / 2, bw, bh);

        ctx.font = '20px serif';
        const icon = b.type === 'feria' ? '🛒' : b.type === 'tienda' ? '🏪' : '🏠';
        ctx.fillText(icon, sp.x, sp.y);

        // Etiqueta discreta solo si estás cerca
        const distPlayer = Math.hypot(player.x - b.x, player.y - b.y);
        if (distPlayer < 45) {
          ctx.font = 'bold 12px sans-serif';
          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
          ctx.fillRect(sp.x - 68, sp.y - bh / 2 - 22, 136, 18);
          ctx.fillStyle = '#fde68a';
          ctx.fillText(b.name, sp.x, sp.y - bh / 2 - 13);
        }
      }

      // 5. Vista previa al colocar casa/tienda (verde válido / rojo inválido en calle)
      if (buildMode && previewPos) {
        const sp = this.worldToScreen(previewPos.x, previewPos.y, player.x, player.y);
        const bw = 26 * s;
        const bh = 20 * s;
        ctx.fillStyle = previewValid ? CFG.colors.validBuild : CFG.colors.invalidBuild;
        ctx.strokeStyle = previewValid ? '#22c55e' : '#ef4444';
        ctx.lineWidth = 2.5;
        ctx.fillRect(sp.x - bw / 2, sp.y - bh / 2, bw, bh);
        ctx.strokeRect(sp.x - bw / 2, sp.y - bh / 2, bw, bh);
      }

      // 6. Marcador de calle buscada
      if (targetMarker) {
        const sp = this.worldToScreen(targetMarker.x, targetMarker.y, player.x, player.y);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 18, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 7. Personaje del jugador
      const pScreen = this.worldToScreen(player.x, player.y, player.x, player.y);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.beginPath();
      ctx.arc(pScreen.x, pScreen.y + 6, 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '30px serif';
      ctx.fillText(player.emoji, pScreen.x, pScreen.y);

      ctx.font = 'bold 12px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.strokeText(player.name, pScreen.x, pScreen.y - 22);
      ctx.fillText(player.name, pScreen.x, pScreen.y - 22);

      this.renderMinimap(state);
    }

    // Minimapa SÍ muestra nombres de calles, locales y posición
    renderMinimap(state) {
      const { mapData, player, targetMarker } = state;
      const mctx = this.mmCtx;
      const w = this.mmCanvas.width;
      const h = this.mmCanvas.height;

      mctx.clearRect(0, 0, w, h);
      mctx.fillStyle = 'rgba(10, 15, 25, 0.94)';
      mctx.fillRect(0, 0, w, h);

      const spanX = Math.max(200, mapData.bounds.maxX - mapData.bounds.minX);
      const spanY = Math.max(200, mapData.bounds.maxY - mapData.bounds.minY);
      const scale = Math.min((w - 16) / spanX, (h - 16) / spanY);

      const toMM = (wx, wy) => ({
        x: w / 2 + wx * scale,
        y: h / 2 + wy * scale
      });

      // Plazas en minimapa
      for (const park of mapData.parks) {
        if (!park.points.length) continue;
        mctx.beginPath();
        park.points.forEach((pt, i) => {
          const p = toMM(pt.x, pt.y);
          if (i === 0) mctx.moveTo(p.x, p.y);
          else mctx.lineTo(p.x, p.y);
        });
        mctx.closePath();
        mctx.fillStyle = 'rgba(53, 94, 59, 0.7)';
        mctx.fill();
      }

      // Calles + nombres en minimapa
      mctx.strokeStyle = '#64748b';
      mctx.lineWidth = 1.5;
      mctx.font = 'bold 9px sans-serif';
      mctx.textAlign = 'center';

      for (const road of mapData.roads) {
        mctx.beginPath();
        road.points.forEach((pt, i) => {
          const p = toMM(pt.x, pt.y);
          if (i === 0) mctx.moveTo(p.x, p.y);
          else mctx.lineTo(p.x, p.y);
        });
        mctx.stroke();

        if (road.name && road.points.length >= 2) {
          const mid = road.points[Math.floor(road.points.length / 2)];
          const mp = toMM(mid.x, mid.y);
          mctx.fillStyle = '#e2e8f0';
          mctx.fillText(road.name, mp.x, mp.y - 3);
        }
      }

      // Construcciones aprobadas
      for (const b of mapData.buildings) {
        if (b.status !== 'aprobado') continue;
        const bp = toMM(b.x, b.y);
        mctx.fillStyle = b.type === 'feria' ? '#f59e0b' : '#38bdf8';
        mctx.fillRect(bp.x - 2.5, bp.y - 2.5, 5, 5);
      }

      // Calle buscada
      if (targetMarker) {
        const tp = toMM(targetMarker.x, targetMarker.y);
        mctx.strokeStyle = '#22c55e';
        mctx.lineWidth = 1.5;
        mctx.beginPath();
        mctx.arc(tp.x, tp.y, 5, 0, Math.PI * 2);
        mctx.stroke();
      }

      // Jugador
      const pp = toMM(player.x, player.y);
      mctx.fillStyle = '#ef4444';
      mctx.beginPath();
      mctx.arc(pp.x, pp.y, 3.5, 0, Math.PI * 2);
      mctx.fill();
    }
  }

  window.MarketRenderer = MarketRenderer;
})();