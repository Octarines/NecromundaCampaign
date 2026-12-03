import { Component, computed, input } from '@angular/core';
import { fallbackLogo, GangLogoConfig, validateLogo } from '../../models/gang-logo.model';
import { PixelRect, pixelRect, shadeColor } from '../portraits/ganger-portrait';

export type GangLogoLayerName = 'backdrop' | 'frame' | 'secondary' | 'symbol' | 'ornament';
export interface GangLogoLayer { readonly name: GangLogoLayerName; readonly pixels: readonly PixelRect[]; }
const INK = '#101719';

class PixelCanvas {
  private readonly cells: (string | undefined)[] = new Array(4096);

  dot(left: number, top: number, color: string): void {
    if (!Number.isInteger(left) || !Number.isInteger(top) || left < 0 || top < 0 || left >= 64 || top >= 64) throw new RangeError('Logo pixels must be inside the 64x64 grid.');
    this.cells[top * 64 + left] = color;
  }

  rect(left: number, top: number, width: number, height: number, color: string): void {
    for (let row = top; row < top + height; row += 1) for (let column = left; column < left + width; column += 1) this.dot(column, row, color);
  }

  line(left: number, top: number, right: number, bottom: number, color: string): void {
    const horizontal = Math.abs(right - left);
    const vertical = -Math.abs(bottom - top);
    const stepLeft = left < right ? 1 : -1;
    const stepTop = top < bottom ? 1 : -1;
    let error = horizontal + vertical;
    while (true) {
      this.dot(left, top, color);
      if (left === right && top === bottom) break;
      const doubled = 2 * error;
      if (doubled >= vertical) { error += vertical; left += stepLeft; }
      if (doubled <= horizontal) { error += horizontal; top += stepTop; }
    }
  }

  stamp(rows: readonly string[], left: number, top: number, palette: Readonly<Record<string, string>>): void {
    rows.forEach((row, rowIndex) => Array.from(row).forEach((symbol, column) => {
      if (symbol !== '.') this.dot(left + column, top + rowIndex, palette[symbol]);
    }));
  }

  pixels(): PixelRect[] {
    const pixels: PixelRect[] = [];
    for (let top = 0; top < 64; top += 1) {
      let left = 0;
      while (left < 64) {
        const color = this.cells[top * 64 + left];
        let end = left + 1;
        while (end < 64 && this.cells[top * 64 + end] === color) end += 1;
        if (color) pixels.push(pixelRect(left, top, end - left, 1, color));
        left = end;
      }
    }
    return pixels;
  }
}

function backdrop(config: GangLogoConfig): PixelRect[] {
  const canvas = new PixelCanvas();
  const base = config.backgroundColor;
  const light = shadeColor(base, 17);
  const dark = shadeColor(base, -15);
  canvas.rect(0, 0, 64, 64, base);
  for (let top = 0; top < 64; top += 1) for (let left = 0; left < 64; left += 1) {
    let color: string | undefined;
    switch (config.bgStyle) {
      case 0: if ((left * 19 + top * 37) % 97 < 3) color = light; break;
      case 1: if ((left + top) % 18 < 7) color = shadeColor(config.accentColor, -85); break;
      case 2: if ((left % 15 === 3 && top % 19 > 4) || (top % 19 === 5 && left % 15 < 9)) color = light; break;
      case 3: if (top % 7 === 0 || (left + Math.floor(top / 7) % 2 * 7) % 14 === 0) color = dark; break;
      case 4: if (left % 21 === 0 || top % 21 === 0) color = dark; else if (left % 21 === 3 && top % 21 === 3) color = shadeColor(base, 47); break;
      case 5: if (left % 5 < 2 && top % 5 < 2) color = dark; else if (left % 5 === 2 && top % 5 < 2) color = light; break;
      case 6: color = (Math.floor(left / 8) + Math.floor(top / 12)) % 2 === 0 ? shadeColor(config.accentColor, -85) : light; if (left % 8 === 0 || top % 12 === 0) color = INK; break;
      case 7: if ((left + top) % 16 === 0) color = config.accentColor; else if ((left - top + 64) % 16 === 0) color = shadeColor(config.primaryColor, -45); break;
      case 8: if (left % 12 === 0 || top % 12 === 0) color = light; if (left % 12 === 2 && top % 12 === 2) color = config.accentColor; break;
      case 9: if (left % 9 < 2) color = light; else if (top % 16 < 2) color = dark; break;
    }
    if (color) canvas.dot(left, top, color);
  }
  return canvas.pixels();
}

function shieldContains(kind: number, left: number, top: number): boolean {
  const distance = Math.abs(left - 31);
  switch (kind) {
    case 0: return top >= 10 && top <= 55 && distance <= (top < 35 ? 21 : 21 - Math.floor((top - 35) * .85));
    case 1: {
      const vertical = top - 31;
      const radius = (Math.floor((left + 2) / 5) + Math.floor((top + 2) / 5)) % 2 ? 24 : 27;
      return distance * distance + vertical * vertical <= radius * radius;
    }
    case 2: return top >= 8 && top <= 55 && distance <= Math.min(24, 15 + Math.min(top - 8, 55 - top));
    case 3: return top >= 6 && top <= 55 && distance <= (top < 21 ? Math.floor((top - 5) * 1.5) : 23);
    case 4: return top >= 10 && top <= 53 && distance <= 24 - (top < 15 ? 15 - top : top > 48 ? top - 48 : 0);
    case 6: return top >= 5 && top <= 57 && distance <= (top < 18 ? Math.min(20, 7 + top - 5) : top > 49 ? 15 : 23);
    case 7: return distance + Math.abs(top - 31) <= 28;
    case 8: return top >= 7 && top <= 56 && distance <= Math.min(25, 13 + Math.min(top - 7, 56 - top));
    case 9: return top >= 8 && top <= 56 && distance <= (top < 16 ? 15 + Math.floor((top - 8) * 1.4) : top < 35 ? 25 : 25 - Math.floor((top - 35) * 1.1));
    default: return top >= 10 && top <= 55 && distance <= (top < 32 ? 20 : 20 - Math.floor((top - 32) * .7));
  }
}

function frame(config: GangLogoConfig): PixelRect[] {
  const canvas = new PixelCanvas();
  const primary = config.primaryColor;
  const shadow = shadeColor(primary, -64);
  if (config.frame === 5) {
    for (let feather = 0; feather < 5; feather += 1) {
      canvas.line(5 + feather, 15 + feather * 3, 17, 33 + feather, shadow);
      canvas.line(58 - feather, 15 + feather * 3, 46, 33 + feather, primary);
    }
  }
  for (let top = 4; top < 59; top += 1) for (let left = 4; left < 60; left += 1) {
    if (!shieldContains(config.frame, left, top)) continue;
    const edge = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([deltaLeft, deltaTop]) => !shieldContains(config.frame, left + deltaLeft, top + deltaTop));
    const rim = [[-3, 0], [3, 0], [0, -3], [0, 3]].some(([deltaLeft, deltaTop]) => !shieldContains(config.frame, left + deltaLeft, top + deltaTop));
    let color = edge ? INK : rim ? (left + top < 61 ? primary : shadow) : shadeColor(config.backgroundColor, -9);
    if (!edge && rim && (left * 13 + top * 7) % 23 === 0) color = shadeColor(primary, 40);
    if (config.frame === 4 && rim && (left + top) % 10 < 4) color = INK;
    canvas.dot(left, top, color);
  }
  return canvas.pixels();
}

function secondary(config: GangLogoConfig): PixelRect[] {
  const canvas = new PixelCanvas();
  const color = shadeColor(config.accentColor, -35);
  switch (config.secondary) {
    case 1:
      canvas.line(19, 23, 45, 43, color); canvas.line(19, 43, 45, 23, color);
      for (const [left, top] of [[18, 22], [44, 22], [18, 42], [44, 42]]) { canvas.rect(left, top, 2, 4, color); canvas.rect(left - 1, top + 1, 4, 2, color); }
      break;
    case 2:
      for (let ray = 0; ray < 7; ray += 1) { canvas.line(31, 32, 13 + ray * 6, 18, color); canvas.line(31, 32, 13 + ray * 6, 46, color); }
      break;
    case 3:
      for (const left of [17, 44]) { canvas.rect(left, 24, 3, 6, color); canvas.rect(left - 2, 30, 4, 3, color); canvas.line(left + 1, 32, left - 2, 40, color); }
      break;
    case 4:
      for (const left of [15, 47]) { canvas.line(left, 22, left, 43, color); canvas.line(left, 26, 31, 31, color); canvas.line(left, 40, 31, 35, color); canvas.rect(left - 1, 21, 3, 3, config.accentColor); canvas.rect(left - 1, 42, 3, 3, config.accentColor); }
      break;
    case 5:
      for (let top = 22; top < 46; top += 6) for (const left of [16, 44]) { canvas.rect(left, top, 4, 5, color); canvas.rect(left + 1, top + 1, 2, 3, INK); }
      break;
    case 6:
      for (let tally = 0; tally < 4; tally += 1) canvas.line(20 + tally * 6, 44, 21 + tally * 6, 50, color);
      canvas.line(18, 49, 42, 45, config.accentColor);
      break;
    case 7:
      for (const left of [16, 43]) {
        canvas.rect(left, 22, 5, 23, '#c6b796');
        for (let top = 24; top < 44; top += 4) canvas.rect(left + 1, top, top % 8 === 0 ? 2 : 3, 1, color);
        canvas.rect(left + 1, 21, 3, 3, config.accentColor);
      }
      break;
    case 8:
      for (const [left, top] of [[17, 24], [44, 24], [20, 40], [41, 40]]) {
        canvas.rect(left + 1, top, 1, 2, color); canvas.rect(left, top + 2, 3, 4, config.accentColor); canvas.dot(left, top + 3, config.primaryColor);
      }
      break;
    case 9:
      for (const left of [15, 47]) {
        canvas.line(left, 20, left, 45, color);
        for (let top = 21; top < 46; top += 8) { canvas.line(left, top, 32, top + 4, color); canvas.rect(left - 1, top - 1, 3, 3, config.accentColor); }
      }
      canvas.line(22, 17, 42, 17, color); canvas.line(22, 48, 42, 48, color);
      break;
    case 10:
      for (let top = 42; top <= 50; top += 4) {
        canvas.line(21, top, 31, top + 4, config.accentColor); canvas.line(31, top + 4, 42, top, config.accentColor);
      }
      break;
  }
  return canvas.pixels();
}

function symbol(config: GangLogoConfig): PixelRect[] {
  const canvas = new PixelCanvas();
  const primary = config.primaryColor;
  const accent = config.accentColor;
  const light = shadeColor(primary, 32);
  const shadow = shadeColor(primary, -47);
  switch (config.symbol) {
    case 0:
      for (let top = 19; top <= 43; top += 1) for (let left = 19; left <= 43; left += 1) {
        const distance = (left - 31) ** 2 + (top - 31) ** 2;
        const tooth = left % 8 < 4 || top % 8 < 4;
        if (distance < (tooth ? 149 : 106) && distance > 36) canvas.dot(left, top, left + top < 62 ? primary : shadow);
      }
      canvas.rect(29, 29, 5, 5, accent); canvas.dot(29, 29, light); canvas.rect(30, 30, 2, 2, INK);
      break;
    case 1:
      canvas.stamp([
        '......BBBBBBBB......', '....BBLLLLLLLLBB....', '...BLLLLLLLLLLSSB...', '..BLLLLLLLLLLLSSSB..',
        '..BLLLBLLLLLLSSSSB..', '.BLLLLLBLLLLLSSSSSB.', '.BLLLLLBBLLLSSSSSSB.', '.BLLLLLLBLLSSSSSSSB.',
        '.BLLBBBLLLSSSBBBSSB.', '.BLBBBBBLLSSBBBBBSB.', '.BLBBBBBLLSSBBBBBSB.', '..BLBBBLLLSSSBBBSB..',
        '..BLLLLLLBBSSSSSSB..', '...BLLLLBBBBSSSSB...', '....BLLLBBBBSSSB....', '....BBLLLLSSSSBB....',
        '.....BLBLBLBSB......', '.....BLBLBLBSB......', '......BBBBBBB.......'
      ], 22, 21, { B: INK, L: primary, S: shadow });
      canvas.rect(25, 30, 3, 1, accent); canvas.dot(38, 30, light);
      break;
    case 2:
      for (let row = 0; row < 27; row += 1) {
        const left = row < 12 ? 31 - Math.floor(row / 2) : 33 - Math.floor((row - 12) / 2);
        const width = row < 12 ? 9 : Math.max(1, 10 - Math.floor((row - 12) / 2));
        canvas.rect(left, 18 + row, width, 1, row < 12 ? primary : accent);
        canvas.dot(left, 18 + row, light);
      }
      canvas.line(35, 18, 29, 29, INK); canvas.line(33, 32, 29, 42, shadow);
      break;
    case 3:
      for (let feather = 0; feather < 7; feather += 1) {
        canvas.line(29, 31 + Math.floor(feather / 2), 17 + feather, 22 + feather * 3, shadow);
        canvas.line(28, 30 + Math.floor(feather / 2), 17 + feather, 21 + feather * 3, primary);
        canvas.line(35, 31 + Math.floor(feather / 2), 47 - feather, 22 + feather * 3, shadow);
        canvas.line(36, 30 + Math.floor(feather / 2), 47 - feather, 21 + feather * 3, primary);
      }
      canvas.rect(30, 24, 4, 17, INK); canvas.rect(31, 25, 2, 12, accent); canvas.dot(31, 24, light);
      break;
    case 4:
      for (let offset = -2; offset <= 2; offset += 1) { canvas.line(23 + offset, 21, 42 + offset, 42, offset < 0 ? primary : shadow); canvas.line(41 + offset, 21, 22 + offset, 42, offset < 0 ? light : primary); }
      canvas.line(22, 21, 40, 40, light); canvas.line(42, 21, 24, 40, light);
      canvas.line(18, 37, 27, 45, accent); canvas.line(37, 45, 46, 37, accent);
      canvas.line(22, 42, 18, 47, INK); canvas.line(42, 42, 46, 47, INK);
      break;
    case 5:
      canvas.rect(26, 24, 12, 16, primary); canvas.rect(28, 26, 8, 12, INK); canvas.rect(30, 29, 4, 6, accent); canvas.dot(30, 29, light);
      for (let pin = 0; pin < 4; pin += 1) {
        canvas.line(22, 25 + pin * 4, 25, 25 + pin * 4, primary); canvas.line(38, 25 + pin * 4, 42, 25 + pin * 4, shadow);
        canvas.line(27 + pin * 3, 20, 27 + pin * 3, 23, primary); canvas.line(27 + pin * 3, 40, 27 + pin * 3, 44, shadow);
      }
      canvas.rect(19, 28, 3, 3, accent); canvas.rect(42, 36, 3, 3, accent); canvas.line(20, 23, 20, 27, primary); canvas.line(43, 39, 43, 43, primary);
      break;
    case 6:
      canvas.rect(23, 24, 18, 20, shadow); canvas.rect(25, 21, 4, 5, primary); canvas.rect(35, 18, 4, 8, primary);
      canvas.rect(24, 25, 16, 1, light); canvas.rect(27, 30, 10, 11, INK);
      for (let flame = 0; flame < 7; flame += 1) canvas.rect(28 + flame, 36 - flame % 3 * 2, 1, 5 + flame % 3 * 2, flame % 2 ? accent : shadeColor(accent, 38));
      for (let top = 28; top < 44; top += 5) { canvas.rect(23, top, 4, 1, primary); canvas.rect(37, top, 4, 1, primary); }
      canvas.dot(36, 16, shadow); canvas.dot(38, 13, primary); canvas.dot(26, 18, shadow);
      break;
    case 7:
      for (let row = -9; row <= 9; row += 1) {
        const half = 14 - Math.abs(row);
        canvas.rect(32 - half, 31 + row, half * 2 + 1, 1, Math.abs(row) > 6 ? shadow : primary);
        if (Math.abs(row) < 7) canvas.rect(33 - half, 31 + row, half * 2 - 1, 1, INK);
      }
      canvas.rect(28, 25, 9, 13, accent); canvas.rect(31, 25, 3, 13, INK); canvas.rect(29, 26, 2, 3, light); canvas.dot(35, 35, shadow);
      break;
    case 8:
      canvas.stamp([
        '.......A.......', '......AAA......', '......AAL......', '.....AAALL.....', '..A..AAALL.....', '..AA.AAAALL....',
        '..AAAAAAAALL...', '.AAAAAAAAAALL..', '.AAAALLAAAALL..', 'AAAAALLLAAAALL.', 'AAAAALLLAAAALL.', '.AAAALLLLAALL..',
        '.AAAALLLLLLLL..', '..AAALLLLLLL...', '...AALLLLLL....', '....LLLLLL.....'
      ], 24, 19, { A: accent, L: primary });
      canvas.rect(24, 38, 16, 3, shadow); canvas.rect(27, 41, 10, 3, primary); canvas.rect(30, 44, 4, 3, accent);
      break;
    case 9:
      canvas.line(25, 18, 29, 32, primary); canvas.line(39, 18, 35, 32, primary); canvas.line(32, 18, 32, 31, accent);
      canvas.rect(22, 32, 20, 3, light); canvas.rect(24, 35, 16, 7, shadow); canvas.rect(27, 42, 10, 3, primary); canvas.rect(30, 45, 4, 3, accent);
      for (const left of [27, 31, 35]) canvas.rect(left, 36, 2, 4, accent);
      canvas.line(28, 26, 26, 23, shadow); canvas.line(36, 24, 38, 21, light);
      break;
    case 10:
      for (let offset = 0; offset < 4; offset += 1) {
        canvas.line(26, 22 + offset, 40, 22 + offset, primary); canvas.line(39 + offset, 25, 39 + offset, 31, primary);
        canvas.line(24, 30 + offset, 40, 30 + offset, primary); canvas.line(22 + offset, 33, 22 + offset, 40, shadow);
        canvas.line(25, 39 + offset, 37, 39 + offset, primary);
      }
      canvas.rect(22, 20, 8, 6, accent); canvas.dot(24, 21, INK); canvas.line(20, 24, 17, 26, accent);
      canvas.line(37, 42, 42, 45, light); canvas.line(41, 44, 45, 44, accent);
      break;
    case 11:
      canvas.rect(28, 18, 8, 4, primary); canvas.rect(29, 22, 6, 7, shadow); canvas.rect(24, 29, 16, 17, primary); canvas.rect(26, 30, 12, 14, INK);
      canvas.rect(27, 35, 10, 8, accent); canvas.rect(27, 31, 2, 3, light); canvas.rect(30, 38, 2, 2, light); canvas.dot(35, 35, light);
      canvas.line(25, 29, 29, 26, primary); canvas.line(39, 29, 35, 26, primary);
      break;
    case 12:
      for (let leg = 0; leg < 4; leg += 1) {
        const top = 21 + leg * 7;
        canvas.line(29, 29 + leg * 2, 20, top, primary); canvas.line(20, top, 16, top + (leg < 2 ? -4 : 4), accent);
        canvas.line(35, 29 + leg * 2, 44, top, primary); canvas.line(44, top, 48, top + (leg < 2 ? -4 : 4), accent);
      }
      canvas.rect(28, 26, 8, 13, shadow); canvas.rect(30, 22, 4, 5, primary); canvas.rect(30, 29, 4, 8, accent); canvas.rect(31, 29, 1, 4, light);
      break;
    case 13:
      for (let row = -12; row <= 12; row += 1) {
        const half = Math.min(13, 19 - Math.abs(row));
        canvas.rect(32 - half, 32 + row, half * 2 + 1, 1, Math.abs(row) > 9 ? light : shadow);
        if (Math.abs(row) < 9) canvas.rect(34 - half, 32 + row, half * 2 - 3, 1, INK);
      }
      canvas.rect(29, 23, 7, 19, accent); canvas.rect(30, 25, 2, 14, light);
      for (let top = 26; top < 42; top += 5) canvas.rect(27, top, 11, 2, primary);
      break;
    case 14:
      for (let feather = 0; feather < 5; feather += 1) {
        canvas.line(28, 29 + feather, 16 + feather, 23 + feather * 4, primary);
        canvas.line(36, 29 + feather, 48 - feather, 23 + feather * 4, primary);
      }
      canvas.rect(26, 24, 13, 14, shadow); canvas.rect(28, 25, 9, 11, primary);
      canvas.line(27, 37, 32, 44, primary); canvas.line(37, 37, 32, 44, primary);
      canvas.rect(31, 27, 3, 10, accent); canvas.rect(29, 30, 7, 2, accent); canvas.dot(31, 26, light);
      break;
    case 15:
      canvas.rect(31, 20, 3, 25, primary); canvas.rect(26, 45, 13, 3, shadow); canvas.rect(23, 26, 19, 2, primary); canvas.rect(30, 18, 5, 4, accent);
      for (const left of [23, 41]) {
        canvas.line(left, 28, left - 5, 37, light); canvas.line(left, 28, left + 5, 37, light);
        canvas.rect(left - 5, 38, 11, 2, accent); canvas.rect(left - 3, 40, 7, 2, shadow);
      }
      break;
  }
  return canvas.pixels();
}

function ornament(config: GangLogoConfig): PixelRect[] {
  const canvas = new PixelCanvas();
  const color = config.accentColor;
  const metal = config.primaryColor;
  const dark = shadeColor(color, -53);
  switch (config.ornament) {
    case 1:
      for (const [left, top] of [[16, 15], [46, 15], [12, 30], [50, 30], [23, 48], [39, 48]]) { canvas.rect(left - 1, top - 1, 3, 3, INK); canvas.dot(left, top, metal); canvas.dot(left - 1, top - 1, shadeColor(metal, 40)); }
      break;
    case 2:
      for (let leaf = 0; leaf < 7; leaf += 1) {
        const left = 8 + Math.floor(leaf * leaf / 6);
        const top = 26 + leaf * 4;
        canvas.line(left, top, left + 5, top + 3, dark); canvas.line(63 - left, top, 58 - left, top + 3, color);
        canvas.line(left + 1, top + 1, left + 1, top - 3, metal); canvas.line(62 - left, top + 1, 62 - left, top - 3, metal);
      }
      canvas.line(19, 53, 32, 57, metal); canvas.line(44, 53, 32, 57, metal);
      break;
    case 3:
      for (let top = 38; top < 59; top += 5) for (const left of [9, 51]) { canvas.rect(left, top, 4, 5, metal); canvas.rect(left + 1, top + 1, 2, 3, INK); canvas.dot(left, top, color); }
      break;
    case 4:
      canvas.rect(20, 12, 24, 3, dark);
      for (let spike = 0; spike < 5; spike += 1) { canvas.line(21 + spike * 5, 12, 21 + spike * 5, spike % 2 ? 6 : 3, metal); canvas.dot(21 + spike * 5, spike % 2 ? 6 : 3, color); }
      break;
    case 5:
      for (let row = 0; row < 6; row += 1) { canvas.rect(12 + row % 2, 48 + row, 40 - row % 2 * 2, 1, row === 0 ? metal : dark); }
      canvas.rect(18, 50, 28, 1, color); canvas.rect(20, 52, 23, 1, INK); canvas.line(14, 53, 10, 58, color); canvas.line(49, 53, 53, 58, color);
      break;
    case 6:
      for (const left of [8, 51]) { canvas.rect(left, 14, 5, 24, INK); canvas.rect(left + 1, 14, 2, 23, metal); canvas.rect(left - 1, 18, 7, 2, dark); canvas.rect(left - 1, 31, 7, 2, color); canvas.rect(left, 10, 4, 2, dark); canvas.dot(left + 3, 7, metal); }
      break;
    case 7:
      for (const left of [10, 49]) {
        canvas.rect(left, 28, 5, 22, metal); canvas.rect(left + 1, 29, 1, 18, '#e3e5dc'); canvas.rect(left + 1, 24, 3, 4, color); canvas.dot(left + 2, 23, '#fff0bd');
        canvas.rect(left - 2, 50, 9, 3, dark); canvas.rect(left + 4, 31, 2, 7, metal);
      }
      break;
    case 8:
      for (let thorn = 0; thorn < 6; thorn += 1) {
        const top = 17 + thorn * 7;
        canvas.line(13, top, 10, top + 5, color); canvas.line(10, top + 5, 14, top + 7, metal); canvas.line(12, top + 2, 6, top - 2, metal);
        canvas.line(50, top, 53, top + 5, color); canvas.line(53, top + 5, 49, top + 7, metal); canvas.line(51, top + 2, 57, top - 2, metal);
      }
      break;
    case 9:
      for (const left of [9, 50]) {
        canvas.line(left + 2, 15, left + 2, 48, metal); canvas.line(left + 4, 18, left + 4, 45, dark);
        for (const top of [15, 45]) { canvas.rect(left, top, 7, 5, INK); canvas.rect(left + 1, top + 1, 5, 3, color); canvas.dot(left + 2, top + 1, metal); }
      }
      break;
    case 10:
      for (const left of [15, 43]) {
        canvas.rect(left + 1, 43, 4, 15, metal); canvas.rect(left + 2, 47, 2, 1, INK); canvas.rect(left + 2, 51, 2, 1, INK);
        canvas.rect(left, 41, 7, 7, dark); canvas.rect(left + 1, 42, 5, 5, color); canvas.rect(left + 2, 43, 3, 2, metal);
      }
      break;
  }
  return canvas.pixels();
}

export function buildLogoLayers(value: GangLogoConfig): readonly GangLogoLayer[] {
  const config = validateLogo(value);
  return [
    { name: 'backdrop', pixels: backdrop(config) }, { name: 'frame', pixels: frame(config) },
    { name: 'secondary', pixels: secondary(config) }, { name: 'symbol', pixels: symbol(config) },
    { name: 'ornament', pixels: ornament(config) }
  ];
}

@Component({
  selector: 'app-gang-logo',
  template: `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" shape-rendering="crispEdges" role="img" [attr.aria-label]="name() + ' gang insignia'">
      <title>{{ name() }} gang insignia</title>
      @for (layer of layers(); track layer.name) {
        <g [attr.data-layer]="layer.name">
          @for (pixel of layer.pixels; track $index) {
            <rect [attr.x]="pixel.x" [attr.y]="pixel.y" [attr.width]="pixel.width" [attr.height]="pixel.height" [attr.fill]="pixel.fill" />
          }
        </g>
      }
    </svg>
  `,
  styles: `
    :host { display: inline-block; width: 100%; height: 100%; aspect-ratio: 1; line-height: 0; }
    svg { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
  `
})
export class GangLogoComponent {
  readonly config = input<GangLogoConfig | null | undefined>(null);
  readonly name = input('Unknown');
  readonly accentColor = input('#e5b35d');
  readonly resolvedConfig = computed(() => this.config() ?? fallbackLogo(this.name(), this.accentColor()));
  readonly layers = computed(() => buildLogoLayers(this.resolvedConfig()));
}