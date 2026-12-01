import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withHashLocation } from '@angular/router';
import { App } from './app/app';
import { VoxFeed } from './app/features/vox-feed/vox-feed';
import { SectorMap } from './app/features/sector-map/sector-map';
import { WantedBoard } from './app/features/wanted-board/wanted-board';
import { GangRegistry } from './app/features/gang-registry/gang-registry';

bootstrapApplication(App, {
  providers: [provideRouter([
    { path: 'vox', component: VoxFeed },
    { path: 'map', component: SectorMap },
    { path: 'wanted', component: WantedBoard },
    { path: 'gangs', component: GangRegistry },
    { path: '', redirectTo: 'vox', pathMatch: 'full' },
    { path: '**', redirectTo: 'vox' }
  ], withHashLocation())]
}).catch(console.error);