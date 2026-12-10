import { PALETTE, ROAD, WORLD_WIDTH } from './config.js';
import { clamp, roundedRect } from './utils.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cssWidth = 0;
    this.cssHeight = 0;
    this.viewHeight = 800;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.dpr = 1;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.cssWidth = Math.max(1, rect.width);
    this.cssHeight = Math.max(1, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.cssWidth * this.dpr);
    this.canvas.height = Math.round(this.cssHeight * this.dpr);

    const naturalHeight = WORLD_WIDTH * (this.cssHeight / this.cssWidth);
    this.viewHeight = clamp(naturalHeight, 620, 1000);
    this.scale = Math.min(this.cssWidth / WORLD_WIDTH, this.cssHeight / this.viewHeight);
    this.offsetX = (this.cssWidth - WORLD_WIDTH * this.scale) / 2;
    this.offsetY = (this.cssHeight - this.viewHeight * this.scale) / 2;
    return this.viewHeight;
  }

  render(game, time) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#8fca91';
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    ctx.save();
    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_WIDTH, this.viewHeight);
    ctx.clip();

    if (game.shake > 0 && !this.reducedMotion) {
      const strength = Math.min(1, game.shake / 0.25) * 7;
      ctx.translate((Math.random() - 0.5) * strength, (Math.random() - 0.5) * strength);
    }

    const backgroundDistance = game.mode === 'start' ? time * 22 : game.distance;
    this.drawBackground(backgroundDistance, game.difficulty);
    if (game.finishY !== null) this.drawFinish(game.finishY);

    for (const obstacle of game.obstacles) this.drawObstacle(obstacle);
    if (game.decoy) this.drawDecoy(game.decoy, time);
    if (game.product) this.drawProduct(game.product, time);
    this.drawCourier(game.player, game.elapsed, game.invulnerable);
    this.drawParticles(game.particles);
    this.drawFloaters(game.floaters);
    this.drawVignette();
    if (game.debugHitboxes) this.drawDebugHitboxes(game);

    if (game.flash > 0) {
      ctx.fillStyle = `rgba(255, 110, 88, ${Math.min(0.28, game.flash * 1.2)})`;
      ctx.fillRect(-10, -10, WORLD_WIDTH + 20, this.viewHeight + 20);
    }
    ctx.restore();
  }

  drawBackground(distance, difficulty) {
    const ctx = this.ctx;
    const height = this.viewHeight;
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(-15, -15, WORLD_WIDTH + 30, height + 30);

    this.drawGrassDetails(distance);

    ctx.fillStyle = '#d6cfb9';
    ctx.fillRect(52, -10, 12, height + 20);
    ctx.fillRect(416, -10, 12, height + 20);
    ctx.fillStyle = '#f7f1df';
    ctx.fillRect(56, -10, 7, height + 20);
    ctx.fillRect(417, -10, 7, height + 20);

    const curbOffset = distance % 42;
    ctx.strokeStyle = 'rgba(115, 103, 82, 0.28)';
    ctx.lineWidth = 1.4;
    for (let y = -42 + curbOffset; y < height + 42; y += 42) {
      ctx.beginPath();
      ctx.moveTo(52, y);
      ctx.lineTo(64, y);
      ctx.moveTo(416, y);
      ctx.lineTo(428, y);
      ctx.stroke();
    }

    ctx.fillStyle = PALETTE.road;
    ctx.fillRect(ROAD.left, -10, ROAD.right - ROAD.left, height + 20);

    this.drawRoadTexture(distance);
    this.drawRoadImperfections(distance);

    const dashOffset = distance % 92;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    for (let y = -92 + dashOffset; y < height + 92; y += 92) {
      roundedRect(ctx, 237, y, 6, 43, 3);
      ctx.fill();
    }

    if (difficulty > 0.16) this.drawSpeedLines(distance, difficulty);
  }

  drawRoadTexture(distance) {
    const ctx = this.ctx;
    const span = this.viewHeight + 120;
    const top = -60;
    const roadWidth = ROAD.right - ROAD.left;

    for (let index = 0; index < 58; index += 1) {
      const x = ROAD.left + 12 + ((index * 83 + 29) % (roadWidth - 24));
      const y = ((index * 137 + distance) % span + span) % span + top;
      const width = index % 4 === 0 ? 4 : index % 3 === 0 ? 3 : 2;
      ctx.fillStyle = index % 2 === 0
        ? 'rgba(151, 143, 128, 0.24)'
        : 'rgba(255, 255, 255, 0.3)';
      ctx.beginPath();
      ctx.ellipse(x, y, width, index % 5 === 0 ? 1.6 : 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawRoadImperfections(distance) {
    const ctx = this.ctx;
    const span = this.viewHeight + 360;
    const top = -180;

    const tireWear = [
      { x: 128, offset: 130 },
      { x: 348, offset: 820 },
    ];
    tireWear.forEach((wear) => {
      const y = ((wear.offset + distance) % span + span) % span + top;
      ctx.fillStyle = 'rgba(132, 126, 115, 0.05)';
      roundedRect(ctx, wear.x - 7, y, 14, 120, 7);
      ctx.fill();
    });

    const cracks = [
      { x: 118, offset: 140, length: 66, lean: 0.24 },
      { x: 336, offset: 760, length: 58, lean: -0.2 },
    ];
    cracks.forEach((crack) => {
      const y = ((crack.offset + distance) % span + span) % span + top;
      this.drawRoadCrack(crack.x, y, crack.length, crack.lean);
    });

    const patch = { x: 96, offset: 530, width: 48, height: 16 };
    const patchY = ((patch.offset + distance) % span + span) % span + top;
    ctx.fillStyle = 'rgba(126, 119, 108, 0.12)';
    roundedRect(ctx, patch.x, patchY, patch.width, patch.height, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(91, 84, 74, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const scuff = { x: 246, offset: 980, length: 24, lean: 0.12 };
    const scuffY = ((scuff.offset + distance) % span + span) % span + top;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.17)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(scuff.x, scuffY);
    ctx.lineTo(scuff.x + Math.sin(scuff.lean) * scuff.length, scuffY + scuff.length);
    ctx.stroke();
  }

  drawRoadCrack(x, y, length, lean) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(lean);
    ctx.strokeStyle = 'rgba(83, 77, 68, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(4, length * 0.2);
    ctx.lineTo(-2, length * 0.42);
    ctx.lineTo(7, length * 0.64);
    ctx.lineTo(2, length * 0.81);
    ctx.lineTo(5, length);
    ctx.stroke();

    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(4, length * 0.2);
    ctx.lineTo(14, length * 0.27);
    ctx.lineTo(18, length * 0.38);
    ctx.moveTo(-2, length * 0.5);
    ctx.lineTo(-12, length * 0.57);
    ctx.lineTo(-15, length * 0.69);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.lineTo(6, length * 0.19);
    ctx.stroke();
    ctx.restore();
  }

  drawGrassDetails(distance) {
    const ctx = this.ctx;
    const offset = distance % 116;
    for (let row = -2; row < this.viewHeight / 116 + 2; row += 1) {
      const y = row * 116 + offset;
      const leftX = row % 2 === 0 ? 20 : 35;
      const rightX = WORLD_WIDTH - leftX;
      this.drawGrassTuft(leftX, y + 24);
      this.drawGrassTuft(rightX, y + 70);

      if (row % 3 === 0) {
        this.drawFlower(35, y + 78, '#fff4b8');
        this.drawFlower(WORLD_WIDTH - 30, y + 18, '#ffd5cb');
      }
    }
  }

  drawGrassTuft(x, y) {
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(62, 139, 75, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y + 8);
    ctx.quadraticCurveTo(x - 2, y, x - 7, y - 4);
    ctx.moveTo(x, y + 8);
    ctx.quadraticCurveTo(x + 1, y - 2, x + 2, y - 8);
    ctx.moveTo(x, y + 8);
    ctx.quadraticCurveTo(x + 4, y + 1, x + 8, y - 3);
    ctx.stroke();
  }

  drawFlower(x, y, color) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    for (let index = 0; index < 5; index += 1) {
      const angle = (index / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(angle) * 4, y + Math.sin(angle) * 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e7ad37';
    ctx.beginPath();
    ctx.arc(x, y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  drawSpeedLines(distance, difficulty) {
    const ctx = this.ctx;
    const alpha = (difficulty - 0.16) * 0.28;
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let index = 0; index < 9; index += 1) {
      const x = 84 + ((index * 83) % 320);
      const y = ((index * 149 + distance * 1.55) % (this.viewHeight + 210)) - 105;
      const length = 24 + difficulty * 48;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + length);
      ctx.stroke();
    }
  }

  drawFinish(y) {
    const ctx = this.ctx;
    const centerX = WORLD_WIDTH / 2;

    ctx.fillStyle = '#a4d497';
    roundedRect(ctx, 88, y - 190, 304, 225, 28);
    ctx.fill();
    ctx.strokeStyle = '#79b97c';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#ddd2b9';
    ctx.beginPath();
    ctx.moveTo(198, y - 39);
    ctx.lineTo(282, y - 39);
    ctx.lineTo(300, y + 29);
    ctx.lineTo(180, y + 29);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c4b69b';
    ctx.lineWidth = 2;
    for (let tileY = y - 26; tileY < y + 28; tileY += 20) {
      ctx.beginPath();
      ctx.moveTo(188, tileY);
      ctx.lineTo(292, tileY);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(23, 63, 53, 0.18)';
    roundedRect(ctx, 151, y - 122, 178, 96, 16);
    ctx.fill();

    ctx.fillStyle = '#a86c4c';
    roundedRect(ctx, 275, y - 167, 24, 45, 4);
    ctx.fill();
    ctx.fillStyle = '#fff3dc';
    roundedRect(ctx, 158, y - 116, 164, 81, 8);
    ctx.fill();
    ctx.strokeStyle = '#ddcba9';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#e97963';
    ctx.beginPath();
    ctx.moveTo(143, y - 110);
    ctx.lineTo(centerX, y - 178);
    ctx.lineTo(337, y - 110);
    ctx.lineTo(322, y - 96);
    ctx.lineTo(centerX, y - 153);
    ctx.lineTo(158, y - 96);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c85f50';
    ctx.lineWidth = 3;
    ctx.stroke();

    this.drawHomeWindow(181, y - 87);
    this.drawHomeWindow(271, y - 87);

    ctx.fillStyle = PALETTE.green;
    roundedRect(ctx, 220, y - 83, 40, 48, 6);
    ctx.fill();
    ctx.fillStyle = '#d8b25a';
    ctx.beginPath();
    ctx.arc(251, y - 58, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bba47b';
    roundedRect(ctx, 213, y - 38, 54, 8, 3);
    ctx.fill();

    ctx.fillStyle = '#ffd35a';
    roundedRect(ctx, 267, y - 53, 24, 22, 3);
    ctx.fill();
    ctx.strokeStyle = '#d6a93d';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#e7b641';
    ctx.fillRect(277, y - 52, 4, 20);

    this.drawHomeBush(128, y - 47);
    this.drawHomeBush(352, y - 47);

  }

  drawHomeWindow(x, y) {
    const ctx = this.ctx;
    ctx.fillStyle = '#8dc6d8';
    roundedRect(ctx, x, y, 30, 28, 4);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 15, y);
    ctx.lineTo(x + 15, y + 28);
    ctx.moveTo(x, y + 14);
    ctx.lineTo(x + 30, y + 14);
    ctx.stroke();
    ctx.fillStyle = '#ffe49a';
    ctx.beginPath();
    ctx.arc(x + 7, y + 7, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHomeBush(x, y) {
    const ctx = this.ctx;
    ctx.fillStyle = '#4b9e5c';
    ctx.beginPath();
    ctx.arc(x - 10, y + 3, 13, 0, Math.PI * 2);
    ctx.arc(x + 7, y, 16, 0, Math.PI * 2);
    ctx.arc(x + 17, y + 7, 11, 0, Math.PI * 2);
    ctx.fill();
    this.drawFlower(x + 3, y - 4, '#ffd5cb');
  }

  drawProduct(product, time) {
    const ctx = this.ctx;
    const pulse = 1 + Math.sin(time * 5 + product.phase) * 0.07;
    const bob = Math.sin(time * 4 + product.phase) * 3;
    ctx.save();
    ctx.translate(product.x, product.y + bob);
    ctx.scale(pulse, pulse);

    ctx.fillStyle = 'rgba(255, 211, 90, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.yellow;
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 39, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (product.type === 'bread') this.drawBread();
    if (product.type === 'milk') this.drawMilk();
    if (product.type === 'apple') this.drawApple();
    if (product.type === 'cheese') this.drawCheese();
    ctx.restore();
  }

  drawDecoy(decoy, time) {
    const ctx = this.ctx;
    const pulse = 1 + Math.sin(time * 5 + decoy.phase) * 0.06;
    const bob = Math.sin(time * 4 + decoy.phase) * 3;
    ctx.save();
    ctx.translate(decoy.x, decoy.y + bob);
    ctx.scale(pulse, pulse);

    ctx.fillStyle = 'rgba(255, 211, 90, 0.18)';
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 250, 240, 0.95)';
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.coral;
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 39, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#34433e';
    ctx.beginPath();
    ctx.moveTo(-8, -19);
    ctx.lineTo(-13, -29);
    ctx.lineTo(-3, -25);
    ctx.lineTo(4, -31);
    ctx.lineTo(10, -21);
    ctx.bezierCurveTo(24, -12, 29, 8, 20, 21);
    ctx.bezierCurveTo(9, 30, -14, 28, -24, 16);
    ctx.bezierCurveTo(-31, 3, -23, -13, -8, -19);
    ctx.fill();
    ctx.fillStyle = '#53645d';
    ctx.beginPath();
    ctx.ellipse(-10, 3, 6, 14, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#202e2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, -19);
    ctx.lineTo(10, -20);
    ctx.stroke();

    ctx.fillStyle = PALETTE.coral;
    ctx.beginPath();
    ctx.arc(23, -23, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 17px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 23, -22);
    ctx.restore();
  }

  drawBread() {
    const ctx = this.ctx;
    ctx.save();
    ctx.rotate(-0.14);
    ctx.fillStyle = '#c98232';
    roundedRect(ctx, -24, -17, 48, 34, 15);
    ctx.fill();
    ctx.fillStyle = '#f5bf63';
    roundedRect(ctx, -21, -16, 42, 28, 13);
    ctx.fill();
    ctx.strokeStyle = '#fff0b0';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    [-10, 1, 12].forEach((x) => {
      ctx.beginPath();
      ctx.moveTo(x - 4, -8);
      ctx.lineTo(x + 2, 1);
      ctx.stroke();
    });
    ctx.restore();
  }

  drawMilk() {
    const ctx = this.ctx;
    ctx.fillStyle = '#78bde2';
    ctx.beginPath();
    ctx.moveTo(-17, -11);
    ctx.lineTo(-9, -25);
    ctx.lineTo(11, -25);
    ctx.lineTo(18, -11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fcff';
    roundedRect(ctx, -17, -12, 35, 37, 4);
    ctx.fill();
    ctx.fillStyle = '#d8eff9';
    ctx.beginPath();
    ctx.moveTo(-17, -12);
    ctx.lineTo(-9, -25);
    ctx.lineTo(11, -25);
    ctx.lineTo(18, -12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4b9dc8';
    ctx.fillRect(-17, 2, 35, 12);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 8, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78bde2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, -24);
    ctx.lineTo(10, -24);
    ctx.stroke();
  }

  drawApple() {
    const ctx = this.ctx;
    ctx.fillStyle = '#ef6557';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.bezierCurveTo(-22, -25, -30, -2, -20, 14);
    ctx.bezierCurveTo(-12, 28, -3, 24, 0, 20);
    ctx.bezierCurveTo(5, 25, 15, 27, 22, 12);
    ctx.bezierCurveTo(31, -7, 20, -24, 0, -12);
    ctx.fill();
    ctx.strokeStyle = '#6b5735';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.quadraticCurveTo(0, -22, 5, -26);
    ctx.stroke();
    ctx.fillStyle = '#5ba968';
    ctx.beginPath();
    ctx.ellipse(11, -21, 9, 4.5, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-12, -5, 4, 8, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawCheese() {
    const ctx = this.ctx;
    ctx.fillStyle = '#e5a933';
    ctx.beginPath();
    ctx.moveTo(-24, 17);
    ctx.lineTo(23, 20);
    ctx.lineTo(15, -20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd35a';
    ctx.beginPath();
    ctx.moveTo(-24, 11);
    ctx.lineTo(23, 14);
    ctx.lineTo(15, -20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#dda12f';
    [[-7, 6, 4], [8, 6, 3], [10, -8, 3.5]].forEach(([x, y, radius]) => {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  drawObstacle(obstacle) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(obstacle.x, obstacle.y);
    this.drawObstacleWarning(obstacle);
    ctx.rotate(obstacle.rotation);
    if (obstacle.type === 'car') this.drawCar(obstacle.lane);
    if (obstacle.type === 'puddle') this.drawPuddle();
    if (obstacle.type === 'pothole') this.drawPothole();
    if (obstacle.type === 'tree') this.drawTree();
    if (obstacle.type === 'roadwork') this.drawRoadwork();
    ctx.restore();
  }

  drawObstacleWarning(obstacle) {
    const ctx = this.ctx;
    const width = obstacle.hitWidth;
    const height = obstacle.hitHeight;
    ctx.fillStyle = 'rgba(255, 177, 92, 0.08)';
    roundedRect(ctx, -width / 2, -height / 2, width, height, Math.min(18, height / 2));
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 120, 55, 0.34)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(217, 101, 80, 0.45)';
    [-1, 1].forEach((side) => {
      const x = side * (width / 2 - 3);
      ctx.beginPath();
      ctx.moveTo(x, -8);
      ctx.lineTo(x - side * 9, 0);
      ctx.lineTo(x, 8);
      ctx.closePath();
      ctx.fill();
    });
  }

  drawRoadwork() {
    const ctx = this.ctx;
    ctx.fillStyle = '#b9ab8e';
    roundedRect(ctx, -52, -101, 104, 202, 16);
    ctx.fill();
    ctx.fillStyle = '#cbbd9f';
    roundedRect(ctx, -43, -94, 86, 188, 12);
    ctx.fill();

    ctx.strokeStyle = '#725f43';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -72);
    ctx.lineTo(0, -42);
    ctx.stroke();
    ctx.fillStyle = '#ffd35a';
    ctx.beginPath();
    ctx.moveTo(0, -99);
    ctx.lineTo(-25, -57);
    ctx.lineTo(25, -57);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#73512c';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#73512c';
    ctx.font = '900 25px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, -73);

    this.drawWorker(-27, -17, -0.2);
    this.drawWorker(27, 21, 0.25);
    this.drawBarrier(-39);
    this.drawBarrier(73);
  }

  drawWorker(x, y, rotation) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.fillStyle = 'rgba(23, 63, 53, 0.18)';
    ctx.beginPath();
    ctx.ellipse(3, 8, 14, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#42524d';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, 10);
    ctx.lineTo(-9, 22);
    ctx.moveTo(6, 10);
    ctx.lineTo(9, 22);
    ctx.stroke();
    ctx.fillStyle = '#f27a45';
    roundedRect(ctx, -11, -8, 22, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    ctx.fillRect(-10, 1, 20, 5);
    ctx.fillStyle = '#eeb491';
    ctx.beginPath();
    ctx.arc(0, -13, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd35a';
    ctx.beginPath();
    ctx.arc(0, -16, 9, Math.PI, Math.PI * 2);
    ctx.lineTo(9, -13);
    ctx.lineTo(-9, -13);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawBarrier(y) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(0, y);
    ctx.fillStyle = '#5c5548';
    ctx.fillRect(-44, 5, 7, 15);
    ctx.fillRect(37, 5, 7, 15);
    ctx.fillStyle = '#fff4dc';
    roundedRect(ctx, -52, -7, 104, 16, 4);
    ctx.fill();
    ctx.save();
    roundedRect(ctx, -52, -7, 104, 16, 4);
    ctx.clip();
    ctx.strokeStyle = '#f27a45';
    ctx.lineWidth = 9;
    for (let x = -65; x < 65; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 10);
      ctx.lineTo(x + 14, -9);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#725f43';
    ctx.lineWidth = 2;
    roundedRect(ctx, -52, -7, 104, 16, 4);
    ctx.stroke();
    ctx.restore();
  }

  drawCar(lane) {
    const ctx = this.ctx;
    const bodyColor = lane === 0 ? '#ff8873' : '#67a9cf';
    ctx.fillStyle = 'rgba(23, 63, 53, 0.18)';
    roundedRect(ctx, -35, -48, 78, 108, 23);
    ctx.fill();
    ctx.fillStyle = '#384b49';
    [[-41, -32], [35, -32], [-41, 24], [35, 24]].forEach(([x, y]) => {
      roundedRect(ctx, x, y, 8, 24, 3);
      ctx.fill();
    });
    ctx.fillStyle = bodyColor;
    roundedRect(ctx, -37, -55, 74, 108, 22);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    roundedRect(ctx, -30, -49, 13, 87, 7);
    ctx.fill();
    ctx.fillStyle = '#bce0e7';
    roundedRect(ctx, -27, -28, 54, 30, 10);
    ctx.fill();
    roundedRect(ctx, -25, 14, 50, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#507b82';
    ctx.beginPath();
    ctx.moveTo(-24, 5);
    ctx.lineTo(24, 5);
    ctx.lineTo(21, 14);
    ctx.lineTo(-21, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff2b0';
    roundedRect(ctx, -27, -53, 15, 6, 3);
    ctx.fill();
    roundedRect(ctx, 12, -53, 15, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#b83e3a';
    roundedRect(ctx, -27, 46, 15, 5, 2);
    ctx.fill();
    roundedRect(ctx, 12, 46, 15, 5, 2);
    ctx.fill();
  }

  drawPuddle() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(40, 119, 153, 0.16)';
    ctx.beginPath();
    ctx.ellipse(3, 6, 48, 26, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#68bce0';
    ctx.beginPath();
    ctx.moveTo(-45, 2);
    ctx.bezierCurveTo(-42, -18, -24, -21, -11, -17);
    ctx.bezierCurveTo(3, -32, 19, -17, 22, -13);
    ctx.bezierCurveTo(46, -15, 52, 4, 39, 14);
    ctx.bezierCurveTo(20, 28, 8, 18, -4, 22);
    ctx.bezierCurveTo(-24, 28, -49, 19, -45, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, -8);
    ctx.quadraticCurveTo(-12, -16, 0, -11);
    ctx.moveTo(12, 11);
    ctx.quadraticCurveTo(23, 15, 31, 8);
    ctx.stroke();
  }

  drawPothole() {
    const ctx = this.ctx;
    ctx.fillStyle = '#b6ad9e';
    ctx.beginPath();
    ctx.ellipse(0, 2, 40, 31, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#67655f';
    ctx.beginPath();
    ctx.moveTo(-31, -4);
    ctx.bezierCurveTo(-27, -23, -8, -27, 5, -20);
    ctx.bezierCurveTo(26, -23, 36, -7, 28, 8);
    ctx.bezierCurveTo(18, 26, -8, 26, -23, 15);
    ctx.bezierCurveTo(-34, 10, -35, 2, -31, -4);
    ctx.fill();
    ctx.fillStyle = '#3d4542';
    ctx.beginPath();
    ctx.ellipse(1, 2, 23, 15, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8f877a';
    [[-35, 20, 5], [31, -19, 4], [35, 18, 3]].forEach(([x, y, radius]) => {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  drawTree() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(23, 63, 53, 0.18)';
    ctx.beginPath();
    ctx.ellipse(5, 18, 43, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#795b3d';
    roundedRect(ctx, -8, -3, 16, 33, 6);
    ctx.fill();
    const crowns = [
      [-19, 1, 27, '#3f925b'],
      [17, 4, 29, '#4fa866'],
      [0, -20, 31, '#62b873'],
      [-2, 17, 28, '#438f56'],
      [2, -2, 29, '#55aa65'],
    ];
    for (const [x, y, radius, color] of crowns) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.arc(-8, -22, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  drawCourier(player, elapsed, invulnerable) {
    const ctx = this.ctx;
    if (invulnerable > 0 && Math.floor(invulnerable * 12) % 2 === 0) {
      ctx.globalAlpha = 0.35;
    }

    const bob = this.reducedMotion ? 0 : Math.sin(elapsed * 12) * 1.4;
    ctx.save();
    ctx.translate(player.x, player.y + bob);
    ctx.rotate(player.lean * 0.12);

    ctx.fillStyle = 'rgba(23, 63, 53, 0.2)';
    ctx.beginPath();
    ctx.ellipse(4, 15, 31, 53, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#354946';
    roundedRect(ctx, -7, -49, 14, 29, 7);
    ctx.fill();
    roundedRect(ctx, -7, 22, 14, 31, 7);
    ctx.fill();

    ctx.strokeStyle = PALETTE.greenDark;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(0, 30);
    ctx.moveTo(-18, -30);
    ctx.lineTo(18, -30);
    ctx.stroke();

    ctx.fillStyle = '#45a77a';
    roundedRect(ctx, -14, -30, 28, 61, 12);
    ctx.fill();

    ctx.fillStyle = '#ffd35a';
    roundedRect(ctx, -25, 10, 50, 42, 8);
    ctx.fill();
    ctx.strokeStyle = '#dba93c';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#f4b943';
    ctx.fillRect(-4, 11, 8, 40);
    ctx.fillStyle = PALETTE.greenDark;
    roundedRect(ctx, -11, 25, 22, 11, 4);
    ctx.fill();

    ctx.fillStyle = '#1f6b50';
    ctx.beginPath();
    ctx.ellipse(0, -3, 24, 27, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f2b797';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-17, -11);
    ctx.lineTo(-20, -29);
    ctx.moveTo(17, -11);
    ctx.lineTo(20, -29);
    ctx.stroke();

    ctx.fillStyle = '#f4c3a3';
    ctx.beginPath();
    ctx.arc(0, -17, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd35a';
    ctx.beginPath();
    ctx.arc(0, -20, 15, Math.PI, Math.PI * 2);
    ctx.lineTo(15, -17);
    ctx.lineTo(-15, -17);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e6ad35';
    roundedRect(ctx, -17, -20, 34, 5, 2);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  drawParticles(particles) {
    const ctx = this.ctx;
    for (const particle of particles) {
      ctx.save();
      ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.translate(particle.x, particle.y);
      ctx.rotate(particle.rotation);
      ctx.fillStyle = particle.color;
      if (particle.shape === 0) {
        ctx.beginPath();
        ctx.arc(0, 0, particle.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-particle.size / 2, -particle.size / 3, particle.size, particle.size * 0.66);
      }
      ctx.restore();
    }
  }

  drawFloaters(floaters) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 28px "Segoe UI", sans-serif';
    for (const floater of floaters) {
      ctx.globalAlpha = clamp(floater.life / floater.maxLife, 0, 1);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText(floater.text, floater.x, floater.y);
      ctx.fillStyle = PALETTE.green;
      ctx.fillText(floater.text, floater.x, floater.y);
    }
    ctx.globalAlpha = 1;
  }

  drawDebugHitboxes(game) {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';

    const drawBox = (x, y, width, height, color, fill, label) => {
      const left = x - width / 2;
      const top = y - height / 2;
      ctx.fillStyle = fill;
      ctx.fillRect(left, top, width, height);
      ctx.strokeStyle = color;
      ctx.strokeRect(left, top, width, height);
      ctx.fillStyle = color;
      ctx.fillText(label, left, top - 4);
    };

    drawBox(game.player.x, game.player.y, 38, 62, '#35d99a', 'rgba(53, 217, 154, 0.12)', 'КУРЬЕР');
    for (const obstacle of game.obstacles) {
      drawBox(
        obstacle.x,
        obstacle.y,
        obstacle.hitWidth,
        obstacle.hitHeight,
        '#ff655a',
        'rgba(255, 101, 90, 0.1)',
        obstacle.type.toUpperCase(),
      );
    }
    if (game.product) {
      drawBox(game.product.x, game.product.y, 116, 124, '#e5ad19', 'rgba(255, 211, 90, 0.12)', 'СБОР');
    }
    if (game.decoy) {
      drawBox(game.decoy.x, game.decoy.y, 116, 124, '#ff655a', 'rgba(255, 101, 90, 0.1)', 'МУСОР');
    }
    ctx.restore();
  }

  drawVignette() {
    const ctx = this.ctx;
    const bottomGradient = ctx.createLinearGradient(0, this.viewHeight - 150, 0, this.viewHeight);
    bottomGradient.addColorStop(0, 'rgba(23, 63, 53, 0)');
    bottomGradient.addColorStop(1, 'rgba(23, 63, 53, 0.12)');
    ctx.fillStyle = bottomGradient;
    ctx.fillRect(0, this.viewHeight - 150, WORLD_WIDTH, 150);
  }
}
