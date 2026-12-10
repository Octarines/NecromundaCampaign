import { Component, computed, input } from '@angular/core';
import {
  LucideBeer, LucideBone, LucideChurch, LucideCpu, LucideDices, LucideDroplets,
  LucideFactory, LucideFlame, LucideFlaskConical, LucideFootprints, LucideFuel,
  LucideHeartPulse, LucideHouse, LucideLandmark, LucideMountain, LucidePickaxe,
  LucidePill, LucideRadioTower, LucideRoute, LucideShield, LucideShoppingCart,
  LucideSkull, LucideSprout, LucideStore, LucideSwords, LucideTrainFront,
  LucideTrash2, LucideVault, LucideWaves, LucideWind, LucideWrench, LucideZap
} from '@lucide/angular';
import { TerritoryIconId } from '../../models/territory-icon.model';
import { territorySymbol } from './territory-symbols';

@Component({
  selector: 'app-territory-icon',
  imports: [
    LucideBeer, LucideBone, LucideChurch, LucideCpu, LucideDices, LucideDroplets,
    LucideFactory, LucideFlame, LucideFlaskConical, LucideFootprints, LucideFuel,
    LucideHeartPulse, LucideHouse, LucideLandmark, LucideMountain, LucidePickaxe,
    LucidePill, LucideRadioTower, LucideRoute, LucideShield, LucideShoppingCart,
    LucideSkull, LucideSprout, LucideStore, LucideSwords, LucideTrainFront,
    LucideTrash2, LucideVault, LucideWaves, LucideWind, LucideWrench, LucideZap
  ],
  host: { 'aria-hidden': 'true' },
  template: `
    @switch (resolvedIcon()) {
      @case ('archaeotech') { <svg lucideCpu></svg> }
      @case ('bones') { <svg lucideBone></svg> }
      @case ('bazaar') { <svg lucideShoppingCart></svg> }
      @case ('needle-ways') { <svg lucideFootprints></svg> }
      @case ('tunnels') { <svg lucideTrainFront></svg> }
      @case ('refuse') { <svg lucideTrash2></svg> }
      @case ('gambling') { <svg lucideDices></svg> }
      @case ('workshop') { <svg lucideWrench></svg> }
      @case ('mould') { <svg lucideSprout></svg> }
      @case ('fuel') { <svg lucideFuel></svg> }
      @case ('sludge') { <svg lucideWaves></svg> }
      @case ('fighting-pit') { <svg lucideSwords></svg> }
      @case ('furnace') { <svg lucideFlame></svg> }
      @case ('narco') { <svg lucidePill></svg> }
      @case ('drinking') { <svg lucideBeer></svg> }
      @case ('medical') { <svg lucideHeartPulse></svg> }
      @case ('collapsed') { <svg lucideMountain></svg> }
      @case ('corpse') { <svg lucideSkull></svg> }
      @case ('wastes') { <svg lucideWind></svg> }
      @case ('watch') { <svg lucideShield></svg> }
      @case ('vault') { <svg lucideVault></svg> }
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
  readonly icon = input<TerritoryIconId | undefined>();
  readonly symbol = computed(() => territorySymbol(this.type(), this.types()));
  readonly resolvedIcon = computed(() => this.icon() ?? this.symbol().icon);
}