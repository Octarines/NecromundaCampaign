import { Component, computed, input } from '@angular/core';
import { LucideChurch, LucideDroplets, LucideFactory, LucideFlaskConical, LucideHouse, LucideLandmark, LucidePickaxe, LucideRadioTower, LucideRoute, LucideStore, LucideZap } from '@lucide/angular';
import { territorySymbol } from './territory-symbols';

@Component({
  selector: 'app-territory-icon',
  imports: [LucideChurch, LucideDroplets, LucideFactory, LucideFlaskConical, LucideHouse, LucideLandmark, LucidePickaxe, LucideRadioTower, LucideRoute, LucideStore, LucideZap],
  host: { 'aria-hidden': 'true' },
  template: `
    @switch (symbol().icon) {
      @case ('factory') { <svg lucideFactory></svg> }
      @case ('flask') { <svg lucideFlaskConical></svg> }
      @case ('droplets') { <svg lucideDroplets></svg> }
      @case ('radio') { <svg lucideRadioTower></svg> }
      @case ('store') { <svg lucideStore></svg> }
      @case ('houses') { <svg lucideHouse></svg> }
      @case ('route') { <svg lucideRoute></svg> }
      @case ('church') { <svg lucideChurch></svg> }
      @case ('zap') { <svg lucideZap></svg> }
      @case ('pickaxe') { <svg lucidePickaxe></svg> }
      @default { <svg lucideLandmark></svg> }
    }
  `,
  styles: `:host { display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; } svg { width:22px; height:22px; stroke-width:1.6; }`
})
export class TerritoryIcon {
  readonly type = input.required<string>();
  readonly types = input<readonly string[]>([]);
  readonly symbol = computed(() => territorySymbol(this.type(), this.types()));
}