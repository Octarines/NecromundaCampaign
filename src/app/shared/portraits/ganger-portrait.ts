import { Component, computed, input, signal } from '@angular/core';
import { fallbackPortrait, PortraitConfig, validatePortrait } from '../../models/portrait.model';

export interface PixelRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fill: string;
}

export type PortraitLayerName = 'backdrop' | 'outfit' | 'head' | 'scar' | 'eyes' | 'mouth' | 'hair' | 'headgear';
export interface PortraitLayer {
  readonly name: PortraitLayerName;
  readonly pixels: readonly PixelRect[];
}
type PixelData = readonly [left: number, top: number, width: number, height: number, fill: string];

export function pixelRect(left: number, top: number, width: number, height: number, fill: string): PixelRect {
  if (![left, top, width, height].every(Number.isInteger) || left < 0 || top < 0 || width < 1 || height < 1 || left + width > 64 || top + height > 64) {
    throw new RangeError('Portrait rectangles must use whole pixels inside the 64x64 grid.');
  }
  return { x: left, y: top, width, height, fill };
}

export function pixelPattern(rows: readonly string[], left: number, top: number, palette: Readonly<Record<string, string>>): PixelRect[] {
  const pixels: PixelRect[] = [];
  rows.forEach((row, rowIndex) => {
    let column = 0;
    while (column < row.length) {
      const symbol = row[column];
      let end = column + 1;
      while (end < row.length && row[end] === symbol) end += 1;
      if (symbol !== '.') {
        const fill = palette[symbol];
        if (!fill) throw new TypeError(`Unknown portrait pixel symbol: ${symbol}`);
        pixels.push(pixelRect(left + column, top + rowIndex, end - column, 1, fill));
      }
      column = end;
    }
  });
  return pixels;
}

export function shadeColor(color: string, amount: number): string {
  if (!/^#[\da-f]{6}$/i.test(color) || !Number.isFinite(amount)) throw new TypeError('Invalid portrait shade.');
  return '#' + [1, 3, 5].map(offset => Math.max(0, Math.min(255, Math.round(parseInt(color.slice(offset, offset + 2), 16) + amount))).toString(16).padStart(2, '0')).join('');
}

function rectangles(data: readonly PixelData[]): PixelRect[] {
  return data.map(([left, top, width, height, fill]) => pixelRect(left, top, width, height, fill));
}

const INK = '#181b21';
const METAL = '#778584';
const LIGHT_METAL = '#bbc2ad';
const CLOTH = '#3e4b50';

function backdrop(config: PortraitConfig): PixelRect[] {
  const pixels = rectangles([[0, 0, 64, 64, INK], [2, 2, 60, 60, '#344044']]);
  for (let top = 3; top < 62; top += 1) {
    for (let left = 3; left < 62; left += 1) {
      let fill: string | undefined;
      switch (config.bgStyle) {
        case 0: if (top % 9 === 0) fill = '#63706e'; else if (left < 9 && top % 9 === 8) fill = '#a4a58c'; break;
        case 1: if (top % 8 === 1 || (left + (Math.floor(top / 8) % 2) * 8) % 16 === 0) fill = '#202a2d'; break;
        case 2: if (left % 7 < 3) fill = left % 7 === 0 ? '#63716c' : '#1c2529'; break;
        case 3: if ((left + top) % 22 < 9) fill = (left + top) % 22 === 8 ? '#625a3c' : '#93804b'; break;
        case 4: if ((left === 7 || left === 55) || (top % 17 === 0 && (left < 14 || left > 48))) fill = '#6b8c76'; break;
        case 5: if (Math.abs(left - 30) < 11 + Math.floor(top / 8)) fill = Math.abs(left - 30) < 8 ? '#778277' : '#53645e'; break;
        case 6: if (left < 11 || left > 52) fill = left % 5 === 0 ? '#a99973' : '#554d44'; else if (top < 12) fill = '#51423d'; break;
        case 7: if (Math.abs(left - 32) + Math.max(0, 25 - top) >= 26) fill = left % 6 < 2 ? '#92918b' : '#4e5053'; else fill = '#342d3f'; break;
        case 8: fill = '#292739'; if ((left < 12 || left > 51) && top % 15 < 11) fill = left % 9 < 2 ? '#ed48a7' : '#513958'; break;
        case 9: fill = '#252c44'; if (top > 13 + (Math.floor(left / 9) * 13) % 25) fill = left % 9 === 0 ? '#111b29' : '#354153'; if (top % 6 === 0 && left % 9 > 2 && left % 9 < 6) fill = '#48d9cb'; break;
        case 10: fill = '#243c36'; if (left % 13 < 4) fill = left % 13 === 1 ? '#8bb09a' : '#476657'; if ((left < 10 || left > 53) && top % 8 < 5) fill = '#82e8b3'; break;
        case 11: fill = top % 12 === 0 ? '#66747d' : '#303945'; if (left === 8 || left === 55) fill = '#bb9c54'; break;
      }
      if (fill) pixels.push(pixelRect(left, top, 1, 1, fill));
      else if ((left * 17 + top * 31) % 113 === 0) pixels.push(pixelRect(left, top, 1, 1, '#4b5957'));
    }
  }
  pixels.push(...rectangles([[4, 4, 3, 1, LIGHT_METAL], [4, 5, 1, 2, METAL], [57, 57, 3, 1, METAL], [59, 58, 1, 2, LIGHT_METAL]]));
  if (config.bgStyle === 4) pixels.push(...rectangles([[5, 10, 5, 3, INK], [6, 10, 2, 2, config.accentColor], [53, 44, 5, 4, INK], [54, 45, 2, 2, config.accentColor]]));
  if (config.bgStyle === 6 || config.bgStyle === 11) {
    pixels.push(...pixelPattern([
      'GG........GG', '.GGG.GG.GGG.', '..GGGGGGGG..', 'GGGG.GG.GGGG', '.GG..GG..GG.', '.....GG.....', '....G..G....'
    ], 26, 4, { G: '#c4aa68' }));
  }
  if (config.bgStyle === 6) {
    for (const left of [6, 54]) pixels.push(...rectangles([[left, 38, 4, 15, '#c6b796'], [left + 1, 34, 2, 4, '#e5b35d'], [left + 1, 35, 1, 2, '#fff0bd'], [left - 1, 53, 6, 2, '#8a7354']]));
  }
  if (config.bgStyle === 7) pixels.push(...rectangles([[7, 23, 3, 21, '#ae5064'], [54, 23, 3, 21, '#63a6b0'], [7, 30, 3, 2, '#d6ba76'], [54, 30, 3, 2, '#d6ba76']]));
  if (config.bgStyle === 8) pixels.push(...rectangles([[4, 11, 8, 23, INK], [5, 12, 1, 21, '#48d9cb'], [10, 12, 1, 21, '#48d9cb'], [7, 15, 2, 4, '#ed48a7'], [7, 23, 2, 6, '#ed48a7'], [52, 39, 8, 2, '#ed48a7'], [56, 35, 2, 10, '#ed48a7']]));
  if (config.bgStyle === 11) pixels.push(...rectangles([[4, 27, 8, 12, INK], [5, 28, 6, 3, '#b44f49'], [5, 33, 6, 1, LIGHT_METAL], [5, 36, 4, 1, LIGHT_METAL], [53, 15, 7, 3, '#7798b5']]));
  return pixels;
}

function outfit(config: PortraitConfig): PixelRect[] {
  const accent = config.accentColor;
  const dark = shadeColor(accent, -65);
  const pixels = rectangles([[24, 44, 16, 12, INK], [26, 44, 12, 9, shadeColor(config.skinTone, -38)], [25, 46, 3, 7, shadeColor(config.skinTone, 8)], [17, 51, 30, 13, INK], [9, 55, 46, 9, INK], [4, 61, 56, 3, INK], [12, 56, 40, 8, CLOTH], [21, 52, 23, 12, CLOTH]]);
  const designs: readonly (readonly PixelData[])[] = [
    [[15, 54, 8, 10, '#685044'], [42, 54, 7, 10, '#493a36'], [22, 52, 4, 12, '#a98b63'], [38, 52, 3, 12, '#8a6c4e'], [29, 55, 5, 9, INK], [30, 55, 1, 9, METAL], [14, 58, 8, 1, '#9a7958'], [43, 58, 6, 1, '#9a7958']],
    [[15, 48, 9, 11, INK], [41, 48, 9, 11, INK], [16, 49, 7, 7, METAL], [42, 49, 6, 7, '#515e60'], [17, 49, 5, 1, LIGHT_METAL], [43, 49, 4, 1, LIGHT_METAL], [23, 54, 18, 8, dark], [24, 54, 16, 2, accent], [10, 60, 14, 4, METAL], [41, 60, 13, 4, '#515e60']],
    [[21, 50, 5, 7, '#b0a387'], [38, 50, 5, 7, '#8b806b'], [24, 56, 4, 6, '#b0a387'], [36, 56, 4, 6, '#8b806b'], [31, 55, 1, 9, LIGHT_METAL], [14, 61, 6, 2, accent], [43, 59, 5, 1, METAL]],
    [[14, 55, 13, 9, accent], [38, 55, 12, 9, dark], [16, 56, 8, 1, LIGHT_METAL], [39, 56, 8, 1, accent], [17, 59, 7, 2, INK], [40, 59, 7, 2, INK], [28, 54, 8, 2, METAL]],
    [[22, 50, 3, 7, METAL], [39, 50, 3, 7, METAL], [25, 54, 14, 3, '#4b5656'], [24, 57, 16, 2, LIGHT_METAL], [26, 60, 12, 2, METAL], [29, 58, 6, 5, accent]],
    [[21, 52, 8, 4, accent], [35, 52, 8, 4, dark], [30, 54, 4, 10, dark], [31, 56, 1, 1, LIGHT_METAL], [31, 60, 1, 1, LIGHT_METAL], [41, 59, 8, 1, accent], [43, 60, 4, 2, LIGHT_METAL]],
    [[14, 53, 36, 11, '#6d6653'], [21, 50, 7, 14, '#938773'], [36, 50, 7, 14, '#4d5144'], [14, 58, 9, 6, dark], [41, 55, 7, 7, '#aa916b'], [15, 59, 7, 1, '#c7b992'], [43, 54, 1, 9, '#c7b992'], [27, 54, 10, 2, '#b8a680'], [30, 56, 4, 8, '#b8a680'], [29, 59, 6, 2, '#b44f49']],
    [[13, 53, 38, 11, '#514f40'], [21, 50, 7, 14, accent], [36, 50, 7, 14, dark], [26, 53, 13, 2, '#b9a16d'], [30, 55, 4, 3, '#b9a16d'], [27, 58, 10, 6, INK], [28, 59, 8, 5, '#b9a16d'], [30, 60, 4, 4, '#d5c7a6'], [31, 60, 1, 1, INK], [34, 55, 5, 6, '#d5c7a6'], [35, 56, 3, 1, '#665d4e']],
    [[13, 56, 12, 8, '#29282d'], [39, 53, 12, 11, dark], [21, 50, 5, 12, accent], [38, 50, 5, 12, accent], [27, 54, 10, 10, '#29282d'], [29, 56, 2, 8, METAL], [34, 56, 2, 8, accent], [43, 55, 3, 7, '#b9ed42'], [47, 56, 3, 6, '#48d9cb'], [44, 54, 5, 1, LIGHT_METAL], [16, 59, 6, 2, '#ed48a7']],
    [[11, 53, 15, 8, '#c6b796'], [38, 53, 15, 8, '#978b7b'], [15, 51, 8, 12, '#c6b796'], [41, 51, 7, 12, '#978b7b'], [17, 54, 2, 3, INK], [21, 58, 2, 2, INK], [43, 55, 2, 3, INK], [48, 57, 2, 2, INK], [26, 55, 12, 9, dark], [28, 57, 8, 2, accent], [31, 59, 2, 5, METAL]],
    [[20, 49, 7, 9, '#283d3a'], [37, 49, 7, 9, '#283d3a'], [13, 56, 38, 8, '#24332f'], [24, 53, 16, 11, dark], [25, 54, 14, 3, accent], [28, 59, 8, 5, METAL], [30, 60, 4, 2, '#48d9cb'], [17, 56, 3, 8, '#48d9cb'], [44, 56, 3, 8, '#48d9cb'], [21, 50, 4, 1, LIGHT_METAL], [39, 50, 4, 1, LIGHT_METAL]],
    [[16, 50, 7, 14, METAL], [41, 50, 7, 14, '#51655d'], [18, 51, 3, 10, '#82e8b3'], [43, 51, 3, 10, '#48d9cb'], [24, 53, 16, 11, '#253b34'], [25, 56, 14, 2, accent], [26, 58, 12, 6, INK], [28, 59, 8, 5, METAL], [30, 60, 4, 4, '#82e8b3'], [13, 60, 4, 2, accent], [48, 60, 4, 2, accent]],
    [[11, 52, 14, 12, '#303948'], [39, 52, 14, 12, '#303948'], [12, 53, 12, 2, '#d9c484'], [40, 53, 12, 2, '#d9c484'], [22, 49, 5, 9, '#566576'], [37, 49, 5, 9, '#566576'], [25, 55, 14, 9, '#202732'], [27, 57, 10, 2, METAL], [30, 56, 4, 5, '#d9c484'], [16, 57, 5, 4, accent], [43, 57, 5, 1, LIGHT_METAL], [43, 59, 5, 1, LIGHT_METAL]],
    [[7, 51, 19, 13, INK], [38, 51, 19, 13, INK], [9, 52, 15, 11, '#5b6570'], [40, 52, 15, 11, '#485362'], [10, 53, 13, 2, '#e3e5dc'], [41, 53, 13, 2, '#e3e5dc'], [23, 49, 18, 7, '#596775'], [25, 50, 14, 2, LIGHT_METAL], [25, 57, 14, 7, '#252d38'], [27, 59, 10, 2, accent], [31, 57, 2, 7, '#d9c484'], [13, 58, 7, 2, accent], [44, 58, 7, 2, INK]]
  ];
  pixels.push(...rectangles(designs[config.outfit]));
  for (let left = 15; left < 51; left += 5) pixels.push(pixelRect(left, 63, 2, 1, '#84908a'));
  if (config.outfit === 4) {
    for (let top = 54; top < 63; top += 3) for (let left = 25; left < 39; left += 3) pixels.push(...rectangles([[left, top, 2, 1, LIGHT_METAL], [left, top + 1, 1, 1, INK]]));
  }
  for (const left of [18, 45]) pixels.push(...rectangles([[left, 56, 2, 2, INK], [left, 56, 1, 1, LIGHT_METAL], [left + 1, 62, 1, 1, METAL]]));
  return pixels;
}

function head(config: PortraitConfig): PixelRect[] {
  const skin = config.skinTone;
  const shadow = shadeColor(skin, -34);
  const deep = shadeColor(skin, -61);
  const light = shadeColor(skin, 22);
  const widths = [17, 14, 19, 15, 18, 16];
  const pixels = rectangles([[14, 28, 5, 10, INK], [46, 28, 4, 10, INK], [15, 29, 3, 7, shadow], [47, 30, 2, 6, deep], [16, 30, 1, 3, light], [16, 34, 2, 1, deep]]);
  for (let row = 0; row < 37; row += 1) {
    const taper = row < 6 ? [8, 5, 3, 2, 1, 1][row] : row > 25 ? Math.floor((row - 25) * (config.baseHead === 0 ? .7 : .95)) : 0;
    const half = widths[config.baseHead] - taper;
    const left = 32 - half;
    const width = half * 2 - (row > 26 ? 1 : 0);
    pixels.push(pixelRect(left, 13 + row, width, 1, INK));
    if (row === 0 || row === 36) continue;
    pixels.push(pixelRect(left + 1, 13 + row, width - 2, 1, shadow));
    if (width > 6) pixels.push(pixelRect(left + 2, 13 + row, width - 6, 1, skin));
    if (row > 4 && row < 21) pixels.push(pixelRect(left + 2, 13 + row, 2, 1, light));
    if (row > 22 && row < 33) pixels.push(pixelRect(left + width - 4, 13 + row, 2, 1, deep));
  }
  pixels.push(...rectangles([[25, 18, 11, 1, light], [23, 19, 5, 1, light], [23, 23, 5, 1, shadow], [34, 23, 7, 1, shadow], [23, 24, 3, 1, light], [31, 28, 2, 9, shadow], [30, 31, 1, 6, light], [29, 37, 7, 1, deep], [30, 36, 2, 1, light], [34, 36, 2, 1, shadow], [22, 35, 5, 2, light], [39, 35, 4, 3, shadow], [25, 45, 10, 1, light], [28, 47, 7, 1, shadow], [37, 40, 2, 3, shadow]]));
  for (const [left, top] of [[24, 20], [28, 21], [40, 25], [22, 38], [39, 39], [27, 44]]) pixels.push(pixelRect(left, top, 1, 1, shadow));
  if (config.baseHead === 2 || config.baseHead === 5) pixels.push(...rectangles([[19, 36, 5, 1, deep], [39, 37, 5, 1, deep], [23, 43, 3, 1, shadow]]));
  return pixels;
}

function scar(config: PortraitConfig): PixelRect[] {
  const wound = shadeColor(config.skinTone, -53);
  const raised = shadeColor(config.skinTone, 34);
  const designs: readonly (readonly PixelData[])[] = [
    [],
    [[40, 33, 1, 4, wound], [41, 37, 1, 3, wound], [42, 40, 1, 2, wound], [39, 33, 1, 4, raised], [40, 37, 1, 3, raised], [41, 40, 1, 2, raised], [39, 35, 3, 1, wound]],
    [[23, 21, 1, 4, wound], [24, 25, 1, 5, wound], [25, 30, 1, 3, wound], [24, 21, 1, 4, raised], [25, 25, 1, 4, raised], [26, 31, 1, 2, raised]],
    [[20, 39, 9, 1, wound], [21, 37, 1, 5, INK], [25, 37, 1, 5, INK], [28, 38, 1, 4, INK], [21, 37, 1, 1, LIGHT_METAL], [25, 37, 1, 1, LIGHT_METAL], [28, 38, 1, 1, LIGHT_METAL]],
    [[39, 32, 5, 8, '#87534c'], [38, 35, 2, 3, '#87534c'], [40, 35, 3, 3, '#ab6d59'], [40, 40, 3, 3, '#87534c'], [39, 34, 1, 1, raised], [43, 38, 1, 1, wound]],
    [[41, 22, 4, 4, INK], [42, 22, 2, 1, LIGHT_METAL], [42, 24, 2, 1, METAL], [42, 36, 3, 3, INK], [42, 36, 1, 1, LIGHT_METAL], [40, 42, 2, 2, METAL], [43, 27, 1, 8, shadeColor(config.skinTone, -38)]],
    [[39, 35, 6, 2, wound], [41, 33, 2, 8, wound], [40, 35, 1, 1, raised], [42, 38, 1, 2, raised]],
    [[19, 22, 4, 4, INK], [20, 23, 2, 2, '#48d9cb'], [43, 21, 4, 4, INK], [44, 22, 2, 2, METAL], [44, 35, 4, 4, INK], [45, 36, 2, 2, '#48d9cb'], [46, 26, 1, 9, METAL]]
  ];
  return rectangles(designs[config.scar]);
}

function eyes(config: PortraitConfig): PixelRect[] {
  const brow = shadeColor(config.hairColor, -15);
  const pixels = rectangles([[21, 26, 8, 2, brow], [36, 26, 8, 2, brow], [20, 29, 9, 3, '#704f42'], [36, 29, 9, 3, '#704f42'], [22, 29, 6, 2, '#ded5b4'], [37, 29, 6, 2, '#ded5b4'], [25, 29, 2, 3, INK], [39, 29, 2, 3, INK], [25, 29, 1, 1, LIGHT_METAL], [39, 29, 1, 1, LIGHT_METAL], [21, 32, 7, 1, shadeColor(config.skinTone, -38)], [37, 32, 7, 1, shadeColor(config.skinTone, -38)]]);
  const designs: readonly (readonly PixelData[])[] = [
    [],
    [[20, 26, 9, 3, INK], [36, 26, 9, 3, INK], [22, 31, 5, 1, METAL], [38, 31, 5, 1, METAL]],
    [[36, 25, 9, 9, INK], [38, 25, 6, 1, METAL], [36, 27, 1, 5, METAL], [39, 28, 4, 4, '#ac302f'], [40, 29, 3, 2, '#e94037'], [40, 29, 1, 1, '#fff0bd'], [44, 26, 1, 1, LIGHT_METAL], [44, 32, 1, 1, LIGHT_METAL], [45, 29, 2, 2, '#633b3b']],
    [[21, 29, 8, 1, INK], [36, 29, 8, 1, INK], [22, 31, 6, 1, INK], [37, 31, 6, 1, INK]],
    [[37, 25, 6, 1, '#ddc17b'], [35, 27, 1, 5, '#ddc17b'], [44, 27, 1, 5, '#ddc17b'], [37, 33, 6, 1, '#ddc17b'], [36, 26, 1, 1, '#ddc17b'], [43, 26, 1, 1, '#ddc17b'], [36, 32, 1, 1, '#ddc17b'], [43, 32, 1, 1, '#ddc17b'], [37, 27, 2, 1, '#d6e8df'], [37, 28, 1, 2, '#d6e8df'], [44, 34, 1, 8, '#a6915e'], [43, 42, 1, 2, '#a6915e']],
    [[21, 29, 7, 3, '#d5d3b9'], [37, 29, 7, 3, '#d5d3b9'], [22, 29, 2, 3, INK], [41, 29, 2, 3, INK], [22, 29, 1, 1, LIGHT_METAL], [41, 29, 1, 1, LIGHT_METAL], [20, 25, 6, 1, INK], [39, 25, 6, 1, INK]],
    [[20, 27, 9, 2, config.accentColor], [36, 27, 9, 2, config.accentColor], [19, 28, 2, 5, INK], [44, 28, 2, 5, INK], [22, 32, 6, 1, INK], [37, 32, 6, 1, INK], [42, 33, 2, 3, config.accentColor]],
    [[19, 26, 27, 8, INK], [20, 27, 25, 1, METAL], [21, 28, 8, 4, '#24635f'], [35, 28, 8, 4, '#24635f'], [22, 29, 6, 1, '#48d9cb'], [36, 29, 6, 1, '#82e8b3'], [30, 28, 4, 3, METAL], [44, 30, 3, 5, METAL]]
  ];
  return [...pixels, ...rectangles(designs[config.eyes])];
}

function mouth(config: PortraitConfig): PixelRect[] {
  const dark = shadeColor(config.skinTone, -70);
  const hair = config.hairColor;
  const hairLight = shadeColor(hair, 28);
  const hairDark = shadeColor(hair, -24);
  const designs: readonly (readonly PixelData[])[] = [
    [[26, 41, 11, 1, dark], [28, 43, 7, 1, shadeColor(config.skinTone, 17)], [25, 40, 1, 2, dark]],
    [[25, 40, 1, 2, dark], [26, 41, 12, 3, dark], [38, 39, 1, 3, dark], [27, 41, 10, 1, '#ded4ac'], [30, 41, 1, 1, dark], [35, 41, 1, 1, dark]],
    [[28, 40, 7, 1, dark], [25, 41, 3, 1, dark], [35, 41, 3, 1, dark], [24, 42, 1, 2, dark], [38, 42, 1, 2, dark]],
    [[26, 41, 11, 1, INK], [24, 39, 1, 2, dark], [27, 39, 1, 1, dark], [35, 39, 1, 1, dark], [39, 40, 1, 2, dark], [26, 44, 1, 1, dark], [29, 45, 1, 1, dark], [33, 44, 1, 2, dark], [37, 44, 1, 1, dark], [30, 43, 1, 1, dark]],
    [[25, 40, 14, 5, dark], [26, 40, 12, 2, '#e5d7b6'], [27, 44, 10, 1, '#b9ab8e'], [29, 40, 1, 2, INK], [33, 40, 1, 2, INK], [36, 44, 1, 1, INK], [27, 42, 10, 1, INK]],
    [[26, 40, 12, 1, config.hairColor], [26, 41, 12, 1, dark], [28, 43, 8, 4, config.hairColor], [30, 47, 4, 2, config.hairColor], [29, 44, 1, 2, shadeColor(config.hairColor, 24)], [33, 45, 1, 3, shadeColor(config.hairColor, -24)]],
    [[27, 40, 4, 1, '#982d63'], [33, 40, 4, 1, '#982d63'], [26, 41, 12, 1, INK], [28, 42, 8, 2, '#c8437f'], [29, 42, 4, 1, '#ef85b3']],
    [[26, 39, 5, 1, hair], [33, 39, 5, 1, hair], [27, 41, 10, 1, dark], [27, 39, 2, 1, hairLight]],
    [[25, 39, 6, 2, hair], [33, 39, 6, 2, hair], [22, 38, 4, 2, hair], [38, 38, 4, 2, hair], [22, 36, 2, 3, hair], [40, 36, 2, 3, hair], [26, 39, 3, 1, hairLight], [35, 39, 3, 1, hairLight], [27, 42, 10, 1, dark]],
    [[27, 38, 4, 1, hair], [33, 38, 4, 1, hair], [25, 39, 14, 2, hair], [25, 41, 3, 1, hairDark], [36, 41, 3, 1, hairDark], [27, 39, 3, 1, hairLight], [28, 43, 8, 1, dark]],
    [[19, 32, 3, 8, hair], [21, 38, 5, 7, hair], [23, 44, 5, 3, hairDark], [42, 32, 3, 8, hair], [38, 38, 5, 7, hair], [36, 44, 5, 3, hairDark], [21, 39, 1, 4, hairLight], [39, 41, 1, 4, hairLight], [27, 41, 10, 1, dark]],
    [[22, 37, 3, 8, hair], [39, 37, 3, 8, hair], [25, 39, 14, 2, hair], [24, 44, 16, 3, hair], [27, 47, 10, 3, hairDark], [29, 45, 6, 1, hairLight], [27, 42, 10, 1, dark], [23, 39, 1, 4, hairLight]],
    [[22, 38, 3, 9, hair], [39, 38, 3, 9, hair], [25, 43, 14, 7, hair], [27, 49, 10, 4, hair], [29, 52, 6, 4, hairDark], [31, 55, 2, 3, hair], [27, 46, 1, 5, hairLight], [33, 48, 1, 6, hairLight], [36, 45, 1, 6, hairDark], [27, 41, 10, 1, dark]],
    [[24, 39, 16, 2, hair], [23, 42, 4, 6, hair], [37, 42, 4, 6, hair], [26, 45, 12, 4, hair], [27, 48, 4, 7, hair], [34, 48, 4, 7, hairDark], [28, 54, 2, 3, hair], [35, 54, 2, 3, hair], [28, 47, 1, 6, hairLight], [35, 47, 1, 6, hairLight], [27, 42, 10, 1, dark]],
    [[26, 39, 12, 1, hair], [27, 43, 10, 5, hair], [29, 47, 6, 5, hairDark], [30, 45, 1, 4, hairLight], [28, 50, 8, 3, METAL], [29, 50, 6, 1, LIGHT_METAL], [31, 51, 2, 1, config.accentColor], [30, 53, 4, 3, hair], [27, 41, 10, 1, dark]]
  ];
  return rectangles(designs[config.mouth]);
}

function hair(config: PortraitConfig): PixelRect[] {
  if (config.hair === 0) return [];
  const pixels: PixelRect[] = [];
  const color = config.hairColor;
  for (let top = 3; top < 51; top += 1) {
    for (let left = 11; left < 54; left += 1) {
      let inside = false;
      switch (config.hair) {
        case 1: inside = top >= 11 + Math.floor(Math.abs(left - 31) / 5) && top < 21 + (left % 7 === 0 ? 2 : 0); break;
        case 2: inside = top >= 3 + Math.floor(Math.abs(left - 32) / 2) && top < 19 && left >= 29 && left <= 36; break;
        case 3: inside = top >= 10 + Math.floor(Math.abs(left - 30) / 7) && top < 20 + Math.floor((left - 15) / 4); break;
        case 4: inside = top >= 5 + (left % 9) && top < 22 && left >= 18 && left <= 46; break;
        case 5: inside = top >= 10 + Math.floor(Math.abs(left - 31) / 6) && (top < 20 || left < 21 || left > 43); break;
        case 6: inside = left >= 16 && left <= 48 && top >= 14 && top < 23 && (left < 23 || left > 41 || top < 16) && !(left >= 24 && left <= 40); break;
        case 7: inside = top >= 3 + (left % 7) && top < 20 + Math.floor(Math.abs(left - 32) / 7) && left >= 23 && left <= 42; break;
        case 8: inside = (top >= 11 && top < 20 && left >= 18 && left <= 45) || (left >= 44 && left <= 52 && top >= 7 && top < 48 && (left + Math.floor(top / 5)) % 9 < 7); break;
        case 9: inside = left >= 16 && left <= 39 && top >= 7 + Math.floor((39 - left) / 5) && top < 20 + Math.floor((39 - left) / 2); break;
        case 10: inside = (left >= 19 && left <= 45 && top >= 12 && top < 18) || (left >= 45 && left <= 49 && top >= 18 && top < 50); break;
        case 11: inside = left >= 18 && left <= 46 && top >= 12 + Math.floor(Math.abs(left - 32) / 7) && top < 18; break;
      }
      if (config.hair <= 5 && (left < 15 || left >= 49 || top >= 47)) inside = false;
      if (!inside) continue;
      const edge = left === 15 || left === 48 || top === (config.hair === 2 ? 3 : 10);
      const fill = edge ? INK : shadeColor(color, (left * 3 + top) % 11 === 0 ? 37 : left % 5 === 0 ? -26 : left < 29 ? 10 : -8);
      pixels.push(pixelRect(left, top, 1, 1, fill));
    }
  }
  if (config.hair === 10) for (let top = 23; top < 50; top += 5) pixels.push(...rectangles([[45, top, 5, 2, METAL], [46, top, 2, 1, '#48d9cb']]));
  if (config.hair === 8) pixels.push(...rectangles([[44, 13, 7, 3, config.accentColor], [46, 14, 3, 1, LIGHT_METAL]]));
  return pixels;
}

function headgear(config: PortraitConfig): PixelRect[] {
  const accent = config.accentColor;
  const shadow = shadeColor(accent, -70);
  const pixels: PixelRect[] = [];
  if (config.headgear === 1 || config.headgear === 5 || config.headgear === 8) {
    for (let top = 10; top < 52; top += 1) {
      const inset = top < 19 ? Math.max(0, 10 - (top - 10) * 2) : top > 44 ? Math.floor((top - 44) / 2) : 0;
      const left = 12 + inset;
      const right = 51 - inset;
      const cloth = config.headgear === 8 ? '#786d55' : config.headgear === 1 ? '#3d4540' : shadow;
      if (top < 19 || top > 46) {
        pixels.push(...rectangles([[left, top, right - left + 1, 1, INK], [left + 2, top, right - left - 3, 1, cloth]]));
      } else {
        pixels.push(...rectangles([[left, top, 8, 1, INK], [right - 7, top, 8, 1, INK], [left + 1, top, 6, 1, cloth], [right - 6, top, 6, 1, cloth], [left + 3, top, 1, 1, config.headgear === 1 ? '#69705a' : accent]]));
      }
    }
    if (config.headgear === 5) pixels.push(...rectangles([[21, 43, 23, 4, shadow], [25, 43, 14, 1, accent], [23, 49, 18, 2, accent], [29, 45, 8, 1, INK]]));
  }
  const designs: readonly (readonly PixelData[])[] = [
    [], [],
    [[17, 37, 30, 2, INK], [22, 39, 20, 8, INK], [25, 47, 14, 3, INK], [23, 39, 18, 5, METAL], [25, 39, 13, 1, LIGHT_METAL], [26, 45, 12, 3, CLOTH], [17, 39, 8, 7, INK], [40, 39, 8, 7, INK], [18, 40, 5, 4, METAL], [42, 40, 5, 4, METAL], [28, 47, 8, 1, accent], [19, 41, 1, 2, LIGHT_METAL], [45, 41, 1, 2, LIGHT_METAL]],
    [[18, 24, 4, 2, INK], [22, 26, 5, 2, INK], [27, 28, 8, 2, INK], [35, 27, 10, 7, INK], [37, 27, 5, 1, METAL], [36, 28, 1, 4, '#485052'], [45, 31, 4, 2, INK], [40, 32, 3, 1, '#30383b']],
    [[20, 3, 24, 2, INK], [18, 5, 28, 13, INK], [20, 5, 6, 11, '#57605d'], [27, 5, 16, 11, '#2b3336'], [21, 6, 1, 9, '#778079'], [20, 16, 24, 3, accent], [12, 19, 40, 3, INK], [16, 19, 32, 1, METAL], [39, 16, 2, 2, LIGHT_METAL]],
    [],
    [[22, 9, 20, 2, INK], [17, 11, 30, 14, INK], [19, 12, 26, 10, CLOTH], [21, 12, 9, 1, METAL], [31, 10, 3, 13, accent], [15, 23, 34, 3, INK], [17, 23, 30, 1, METAL], [17, 26, 4, 8, CLOTH], [44, 26, 4, 8, CLOTH], [21, 14, 1, 4, '#637373'], [42, 14, 1, 1, LIGHT_METAL]],
    [[23, 11, 19, 1, INK], [17, 12, 30, 10, INK], [19, 13, 26, 6, shadow], [22, 13, 18, 1, accent], [17, 21, 32, 3, CLOTH], [23, 24, 27, 1, INK], [30, 20, 5, 2, LIGHT_METAL], [20, 15, 1, 3, accent], [38, 17, 4, 1, shadeColor(accent, -30)]],
    [[19, 8, 5, 10, '#c6b796'], [20, 4, 3, 4, '#e5a84c'], [21, 5, 1, 2, '#fff0bd'], [41, 9, 5, 9, '#c6b796'], [42, 5, 3, 4, '#e5a84c'], [43, 6, 1, 2, '#fff0bd'], [21, 48, 23, 3, '#b6a580'], [26, 48, 2, 3, '#665d4e']],
    [[18, 34, 28, 3, '#786d55'], [21, 37, 23, 12, INK], [22, 38, 21, 9, '#8c7c61'], [24, 39, 17, 2, '#b3a383'], [25, 43, 14, 1, INK], [25, 46, 15, 1, '#524c40'], [29, 40, 2, 7, INK], [35, 40, 2, 7, INK], [18, 39, 4, 5, METAL], [43, 39, 4, 5, METAL]],
    [[17, 18, 31, 3, '#4e394e'], [20, 16, 11, 8, INK], [34, 16, 11, 8, INK], [21, 17, 9, 6, METAL], [35, 17, 9, 6, METAL], [22, 18, 7, 4, '#ed48a7'], [36, 18, 7, 4, '#48d9cb'], [23, 18, 3, 1, '#ffd4ed'], [37, 18, 3, 1, '#d4fff0'], [31, 19, 3, 2, METAL]],
    [[21, 37, 23, 12, INK], [23, 38, 19, 8, '#35534a'], [26, 39, 13, 2, METAL], [28, 42, 9, 5, '#48d9cb'], [30, 43, 5, 1, '#b4ffdc'], [18, 36, 5, 12, METAL], [43, 36, 5, 12, METAL], [19, 38, 3, 7, '#48d9cb'], [44, 38, 3, 7, '#48d9cb'], [20, 48, 5, 5, '#35534a'], [40, 48, 5, 5, '#35534a']],
    [[21, 8, 22, 3, INK], [16, 11, 32, 15, INK], [18, 12, 28, 11, '#465467'], [20, 12, 24, 2, '#68768a'], [30, 10, 4, 9, '#d9c484'], [16, 24, 32, 11, INK], [18, 25, 28, 7, '#284c61'], [20, 26, 23, 1, '#87c9da'], [19, 27, 4, 3, '#51869a'], [16, 33, 6, 10, '#465467'], [42, 33, 6, 10, '#465467'], [20, 39, 5, 6, '#d9c484'], [40, 39, 5, 6, '#d9c484']],
    [[19, 8, 26, 4, INK], [14, 12, 36, 31, INK], [16, 13, 32, 9, '#5b6570'], [19, 14, 26, 2, '#e3e5dc'], [17, 23, 30, 9, '#334f5a'], [19, 24, 26, 2, '#98c9d1'], [17, 33, 30, 12, '#5b6570'], [24, 35, 16, 11, INK], [26, 36, 12, 2, METAL], [26, 40, 12, 2, METAL], [30, 15, 4, 6, '#d9c484'], [14, 43, 9, 5, '#e3e5dc'], [41, 43, 9, 5, '#e3e5dc']]
  ];
  pixels.push(...rectangles(designs[config.headgear]));
  if (config.headgear === 2) for (let left = 26; left < 40; left += 3) pixels.push(...rectangles([[left, 41, 1, 3, INK], [left + 1, 41, 1, 1, LIGHT_METAL]]));
  return pixels;
}

export function buildPortraitLayers(value: PortraitConfig): readonly PortraitLayer[] {
  const config = validatePortrait(value);
  return [
    { name: 'backdrop', pixels: backdrop(config) },
    { name: 'outfit', pixels: outfit(config) },
    { name: 'head', pixels: head(config) },
    { name: 'scar', pixels: scar(config) },
    { name: 'eyes', pixels: eyes(config) },
    { name: 'mouth', pixels: mouth(config) },
    { name: 'hair', pixels: hair(config) },
    { name: 'headgear', pixels: headgear(config) }
  ];
}

@Component({
  selector: 'app-ganger-portrait',
  template: `
    @if (imageUrl() && failedUrl() !== imageUrl()) {
      <img [src]="imageUrl()" [alt]="name() + ' portrait'" referrerpolicy="no-referrer" (error)="failedUrl.set(imageUrl())">
    } @else {
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" shape-rendering="crispEdges" role="img" [attr.aria-label]="name() + ' portrait'">
      <title>{{ name() }} portrait</title>
      @for (layer of layers(); track layer.name) {
        <g [attr.data-layer]="layer.name">
          @for (pixel of layer.pixels; track $index) {
            <rect [attr.x]="pixel.x" [attr.y]="pixel.y" [attr.width]="pixel.width" [attr.height]="pixel.height" [attr.fill]="pixel.fill" />
          }
        </g>
      }
    </svg>
    }
  `,
  styles: `
    :host { display: inline-block; width: 100%; height: 100%; aspect-ratio: 1; line-height: 0; }
    svg { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
    img { display: block; width: 100%; height: 100%; object-fit: cover; image-rendering: auto; }
  `
})
export class GangerPortraitComponent {
  readonly config = input<PortraitConfig | null | undefined>(null);
  readonly portraitUrl = input('');
  readonly failedUrl = signal('');
  readonly imageUrl = computed(() => {
    try {
      const url = new URL(this.portraitUrl().trim());
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
    } catch { return ''; }
  });
  readonly name = input('Unknown');
  readonly accentColor = input('#e5b35d');
  readonly resolvedConfig = computed(() => this.config() ?? fallbackPortrait(this.name(), this.accentColor()));
  readonly layers = computed(() => buildPortraitLayers(this.resolvedConfig()));
}