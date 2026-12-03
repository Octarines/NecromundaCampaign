import { Component, ElementRef, input, model, signal, viewChild } from '@angular/core';
import { LucideChevronLeft, LucideChevronRight, LucideDownload, LucideShuffle } from '@lucide/angular';
import {
  ACCENT_COLORS, fallbackPortrait, HAIR_COLORS, PortraitColor, PortraitConfig,
  PORTRAIT_OPTIONS, PORTRAIT_STYLES, PortraitSlot, SKIN_TONES, validatePortrait
} from '../../models/portrait.model';
import { GangerPortraitComponent } from './ganger-portrait';

@Component({
  selector: 'app-portrait-editor',
  imports: [GangerPortraitComponent, LucideChevronLeft, LucideChevronRight, LucideDownload, LucideShuffle],
  template: `
    <fieldset class="portrait-editor" [disabled]="disabled()">
      <legend>IDENTITY RECORD</legend>
      <header class="editor-toolbar">
        <span class="terminal-label">PICT / 64</span>
        <div class="toolbar-actions">
          <button type="button" title="Randomize portrait" aria-label="Randomize portrait" (click)="randomize()">
            <svg lucideShuffle aria-hidden="true"></svg>
          </button>
          <button type="button" title="Download portrait PNG" aria-label="Download portrait PNG" [disabled]="exporting()" [attr.aria-busy]="exporting()" (click)="downloadPng()">
            <svg lucideDownload aria-hidden="true"></svg>
          </button>
        </div>
      </header>
      <label class="style-picker">
        <span class="control-label">Gang style</span>
        <select #styleChoice aria-label="Gang style" (change)="applyStyle(styleChoice.value); styleChoice.value = ''">
          <option value="">Custom / select style</option>
          @for (style of styles; track style.name) {
            <option [value]="style.name">{{ style.name }}</option>
          }
        </select>
      </label>
      <div class="editor-layout">
        <div class="preview-column">
          <div class="crt-bezel">
            <div class="crt-screen"><app-ganger-portrait #preview [config]="config()" [name]="name()" /></div>
          </div>
          <span class="record-name">{{ name() }}</span>
          <span class="record-status"><span aria-hidden="true"></span> PICT CAPTURE</span>
        </div>
        <div class="controls">
          @for (control of controls; track control.slot) {
            <div class="stepper-row">
              <span class="control-label">{{ control.label }}</span>
              <div class="stepper">
                <button type="button" [attr.aria-label]="'Previous ' + control.label" [title]="'Previous ' + control.label" (click)="step(control.slot, -1)">
                  <svg lucideChevronLeft aria-hidden="true"></svg>
                </button>
                <output aria-live="polite" [attr.aria-label]="control.label">{{ options[control.slot][config()[control.slot]] }}</output>
                <button type="button" [attr.aria-label]="'Next ' + control.label" [title]="'Next ' + control.label" (click)="step(control.slot, 1)">
                  <svg lucideChevronRight aria-hidden="true"></svg>
                </button>
              </div>
            </div>
          }
        </div>
      </div>
      <div class="colors">
        @for (palette of palettes; track palette.key) {
          <div class="palette-row">
            <span class="control-label">{{ palette.label }}</span>
            <div class="swatches" role="group" [attr.aria-label]="palette.label + ' colors'">
              @for (color of palette.colors; track color) {
                <button class="swatch" type="button" [style.background-color]="color" [attr.aria-label]="palette.label + ' ' + color" [title]="palette.label + ' ' + color" [attr.aria-pressed]="config()[palette.key].toLowerCase() === color" (click)="setColor(palette.key, color)"></button>
              }
              <input type="color" [attr.aria-label]="'Custom ' + palette.label + ' color'" [title]="'Custom ' + palette.label + ' color'" [value]="config()[palette.key]" (input)="changeColor(palette.key, $event)">
            </div>
          </div>
        }
      </div>
      @if (error()) { <p class="export-error" role="alert">{{ error() }}</p> }
    </fieldset>
  `,
  styles: `
    :host { display: block; min-width: 0; color: #d3d8c6; font-family: 'Courier New', monospace; font-size: 12px; letter-spacing: 0; }
    *, *::before, *::after { box-sizing: border-box; }
    .portrait-editor { margin: 0; min-width: 0; padding: 8px 12px 12px; border: 2px solid #778179; border-right-color: #222b29; border-bottom-color: #222b29; border-radius: 0; background: repeating-linear-gradient(0deg, #303a37 0, #303a37 2px, #323c39 2px, #323c39 4px); }
    legend { padding: 0 6px; color: #e5b35d; font-size: 11px; font-weight: bold; }
    .editor-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-bottom: 8px; border-bottom: 1px solid #59665c; }
    .terminal-label { color: #b7c1af; font-weight: bold; }
    .toolbar-actions { display: flex; gap: 6px; }
    button { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; width: 30px; height: 30px; padding: 4px; color: #e2d9b8; background: #48534c; border: 1px solid #85917e; border-right-color: #19231f; border-bottom-color: #19231f; border-radius: 0; cursor: pointer; }
    button:hover:enabled { background: #5a6858; color: #fff3cc; }
    button:active:enabled { border-color: #19231f #85917e #85917e #19231f; }
    button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid #f1c96e; outline-offset: 3px; }
    button:disabled, input:disabled, select:disabled { opacity: .4; cursor: not-allowed; }
    svg { width: 16px; height: 16px; }
    .style-picker { display: grid; grid-template-columns: 60px minmax(0, 1fr); align-items: center; gap: 8px; padding-top: 10px; }
    select { width: 100%; min-width: 0; min-height: 30px; padding: 4px; border: 1px solid #85917e; border-radius: 0; background: #202b26; color: #e2d9b8; font: inherit; font-size: 11px; }
    .editor-layout { display: grid; grid-template-columns: 152px minmax(0, 1fr); align-items: start; gap: 14px; padding: 12px 0; }
    .preview-column { display: flex; flex-direction: column; align-items: center; gap: 8px; min-width: 0; }
    .crt-bezel { padding: 10px; border: 2px solid #1c2722; border-right-color: #75816f; border-bottom-color: #75816f; background: #202a26; }
    .crt-screen { position: relative; width: 128px; height: 128px; overflow: hidden; background: #18251f; }
    .crt-screen::after { content: ''; pointer-events: none; position: absolute; inset: 0; background: repeating-linear-gradient(0deg, transparent 0, transparent 3px, #07120b38 3px, #07120b38 4px); box-shadow: inset 0 0 12px #0e201b55; }
    .record-name { width: 100%; color: #e5b35d; font-size: 12px; text-align: center; overflow-wrap: anywhere; }
    .record-status { display: flex; align-items: center; gap: 6px; font-size: 9px; color: #a4b696; }
    .record-status span { width: 5px; height: 5px; background: #a2ad55; }
    .controls { display: grid; gap: 4px; min-width: 0; }
    .stepper-row { display: grid; grid-template-columns: 60px minmax(0, 1fr); gap: 6px; align-items: center; min-width: 0; }
    .control-label { color: #b8c2ad; font-size: 10px; overflow-wrap: anywhere; }
    .stepper { display: grid; grid-template-columns: 28px minmax(0, 1fr) 28px; min-width: 0; background: #202b26; }
    .stepper button { width: 28px; height: 30px; }
    output { display: flex; align-items: center; justify-content: center; min-width: 0; min-height: 30px; padding: 3px 4px; font-size: 10px; line-height: 1.2; text-align: center; overflow-wrap: anywhere; }
    .colors { display: grid; gap: 8px; padding-top: 10px; border-top: 1px solid #59665c; }
    .palette-row { display: grid; grid-template-columns: 60px minmax(0, 1fr); gap: 8px; align-items: center; }
    .swatches { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
    .swatch { width: 22px; height: 22px; padding: 0; border: 2px solid #1c2722; }
    .swatch[aria-pressed='true'] { outline: 2px solid #f1d98a; outline-offset: 1px; }
    input[type='color'] { width: 26px; height: 24px; padding: 1px; border: 1px solid #85917e; border-radius: 0; background: #202b26; cursor: pointer; }
    .export-error { margin: 10px 0 0; color: #ffb5a2; line-height: 1.4; overflow-wrap: anywhere; }
    @media (max-width: 520px) { .editor-layout { grid-template-columns: minmax(0, 1fr); gap: 14px; } .preview-column { justify-self: center; width: 152px; } }
  `
})
export class PortraitEditorComponent {
  readonly config = model.required<PortraitConfig>();
  readonly disabled = input(false);
  readonly name = input('Unknown');
  readonly error = signal('');
  readonly exporting = signal(false);
  readonly preview = viewChild<GangerPortraitComponent, ElementRef<HTMLElement>>('preview', { read: ElementRef });
  readonly options = PORTRAIT_OPTIONS;
  readonly styles = PORTRAIT_STYLES;
  readonly controls: readonly { slot: PortraitSlot; label: string }[] = [
    { slot: 'baseHead', label: 'Head' }, { slot: 'eyes', label: 'Eyes' },
    { slot: 'mouth', label: 'Mouth' }, { slot: 'hair', label: 'Hair' },
    { slot: 'headgear', label: 'Headgear' }, { slot: 'scar', label: 'Scar' },
    { slot: 'outfit', label: 'Outfit' }, { slot: 'bgStyle', label: 'Backdrop' }
  ];
  readonly palettes: readonly { key: PortraitColor; label: string; colors: readonly string[] }[] = [
    { key: 'skinTone', label: 'Skin', colors: SKIN_TONES },
    { key: 'hairColor', label: 'Hair', colors: HAIR_COLORS },
    { key: 'accentColor', label: 'Accent', colors: ACCENT_COLORS }
  ];

  applyStyle(name: string): void {
    if (this.disabled()) return;
    const style = this.styles.find(candidate => candidate.name === name);
    if (!style) return;
    this.config.update(current => validatePortrait({ ...current, ...style.config }));
    this.error.set('');
  }

  step(slot: PortraitSlot, direction: number): void {
    if (this.disabled()) return;
    const length = this.options[slot].length;
    this.config.update(current => ({ ...current, [slot]: ((current[slot] + direction) % length + length) % length }));
  }

  setColor(key: PortraitColor, color: string): void {
    if (this.disabled()) return;
    try {
      this.config.set(validatePortrait({ ...this.config(), [key]: color }));
      this.error.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Invalid portrait color.');
    }
  }

  changeColor(key: PortraitColor, event: Event): void {
    this.setColor(key, (event.target as HTMLInputElement).value);
  }

  randomize(): void {
    if (this.disabled()) return;
    const seed = crypto.getRandomValues(new Uint32Array(2));
    this.config.set(fallbackPortrait(`${seed[0]}:${seed[1]}`, ACCENT_COLORS[seed[1] % ACCENT_COLORS.length]));
    this.error.set('');
  }

  async downloadPng(): Promise<void> {
    if (this.disabled() || this.exporting()) return;
    this.error.set('');
    this.exporting.set(true);
    let svgUrl: string | undefined;
    let pngUrl: string | undefined;
    try {
      const source = this.preview()?.nativeElement.querySelector('svg');
      if (!source) throw new Error('Portrait preview is not ready.');
      const svg = source.cloneNode(true) as SVGSVGElement;
      svg.setAttribute('width', '256');
      svg.setAttribute('height', '256');
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const serialized = new XMLSerializer().serializeToString(svg);
      svgUrl = URL.createObjectURL(new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' }));
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('Could not decode the portrait SVG.'));
        image.src = svgUrl!;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('PNG export requires a 2D canvas.');
      context.imageSmoothingEnabled = false;
      context.drawImage(image, 0, 0, 256, 256);
      const png = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not encode the portrait PNG.')), 'image/png');
      });
      pngUrl = URL.createObjectURL(png);
      const anchor = document.createElement('a');
      anchor.href = pngUrl;
      anchor.download = `${this.name().replace(/[^a-z\d_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'ganger'}-portrait.png`;
      anchor.click();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Portrait export failed.');
    } finally {
      if (svgUrl) URL.revokeObjectURL(svgUrl);
      if (pngUrl) URL.revokeObjectURL(pngUrl);
      this.exporting.set(false);
    }
  }
}