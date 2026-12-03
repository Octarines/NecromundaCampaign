import { Component } from '@angular/core';

@Component({
  selector: 'app-industrial-schematic',
  standalone: true,
  template: `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 510"
      preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="industrial-dots" width="8" height="8" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.65" fill="currentColor" stroke="none" />
        </pattern>
        <pattern id="industrial-hatch" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M-1 1 1-1 M0 5 5 0 M4 6 6 4" />
        </pattern>
        <symbol id="industrial-vat" viewBox="0 0 32 32">
          <circle cx="16" cy="16" r="14" />
          <circle cx="16" cy="16" r="11" />
          <circle cx="16" cy="16" r="7" />
          <path d="M16 0V6 M16 26V32 M0 16H6 M26 16H32 M12 14H20V18H12Z M6 6 9 9 M23 23 26 26" />
        </symbol>
        <symbol id="industrial-machine" viewBox="0 0 14 18">
          <path d="M2 3H12V15H2Z M4 0V3 M10 0V3 M4 15V18 M10 15V18 M0 6H2 M12 6H14 M0 12H2 M12 12H14 M5 6H9V12H5Z" />
        </symbol>
        <symbol id="industrial-valve" viewBox="0 0 10 10">
          <path d="M1 2 9 8V2L1 8Z M5 0V3 M3 0H7" />
        </symbol>
        <symbol id="industrial-factory" viewBox="0 0 56 66">
          <path d="M0 0H56V26H51V42H56V66H34V61H22V66H0Z M4 4H52V22H47V46H52V57H4Z M4 26H43 M4 42H43 M18 4V22 M37 4V22 M4 50H48 M8 61H17 M39 61H48" />
          <rect x="6" y="6" width="9" height="14" fill="url(#industrial-hatch)" />
          @for (offset of machineOffsets; track offset) {
            <use href="#industrial-machine" [attr.x]="offset" y="27" width="14" height="18" />
          }
          <path d="M22 0V-4H34V0 M56 8H60V18H56 M0 49H-4V59H0" />
        </symbol>
        <symbol id="industrial-cooling" viewBox="0 0 56 66">
          <path d="M0 0H56V66H0Z M4 4H52V62H4Z M7 7H25V59H7Z M31 7H49V59H31Z M25 17H31 M25 49H31 M18 0V-4H38V0 M18 66V70H38V66" />
          @for (offset of finOffsets; track offset) {
            <path [attr.d]="'M7 ' + offset + 'H25 M31 ' + offset + 'H49'" />
          }
          <circle cx="28" cy="33" r="3" />
        </symbol>
        <symbol id="industrial-refinery" viewBox="0 0 56 66">
          <path d="M0 0H56V66H0Z M4 4H52V62H4Z M6 36H50 M6 39H50 M9 52H47V59H9Z M15 0V-4 M41 0V-4 M0 47H9 M47 47H56" />
          <use href="#industrial-vat" x="4" y="5" width="26" height="26" />
          <use href="#industrial-vat" x="27" y="13" width="24" height="24" />
          <path d="M17 31V43H39V37 M17 46H39 M23 43V52 M32 46V52" />
          <rect x="10" y="53" width="36" height="5" fill="url(#industrial-hatch)" />
        </symbol>
        <symbol id="industrial-bays" viewBox="0 0 56 66">
          <path d="M0 0H56V66H0Z M4 4H52V62H4Z M25 4V62 M31 4V62 M0 14H4 M52 14H56 M0 51H4 M52 51H56" />
          @for (offset of bayOffsets; track offset) {
            <use href="#industrial-machine" x="7" [attr.y]="offset" width="14" height="18" />
            <use href="#industrial-machine" x="35" [attr.y]="offset" width="14" height="18" />
            <path [attr.d]="'M4 ' + (offset + 18) + 'H25 M31 ' + (offset + 18) + 'H52'" />
          }
        </symbol>
      </defs>

      <rect class="grid" x="8" y="8" width="464" height="494" fill="url(#industrial-dots)" stroke="none" />
      <g class="boundary">
        <path d="M8 70V8H155 M325 8H472V160 M472 350V502H351 M170 502H8V360" />
      </g>
      <g class="districts">
        @for (footprint of districtFootprints; track footprint) {
          <path [attr.d]="footprint" fill="url(#industrial-dots)" />
        }
        <path d="M18 238 48 216 67 224 76 252 58 287 20 279Z M336 397 365 385 392 402 380 441 354 452 328 433Z" fill="url(#industrial-hatch)" />
        <path d="M23 244 47 225 60 231 65 253 52 276 28 270Z M343 404 363 395 380 407 370 434 353 441 339 428Z" />
      </g>
      <g class="arteries">
        @for (route of arterialRoutes; track route) {
          <path [attr.d]="route" class="artery-bed" />
          <path [attr.d]="route" class="artery-edge" />
          <path [attr.d]="route" class="artery-inner" />
          <path [attr.d]="route" class="artery-axis" />
        }
      </g>
      <g class="pipes">
        @for (route of pipeRoutes; track $index) {
          <path [attr.d]="route" />
        }
        @for (junction of junctions; track $index) {
          <use href="#industrial-valve" width="10" height="10" [attr.transform]="junction" />
        }
      </g>
      <g class="structures">
        @for (structure of structures; track $index) {
          <use [attr.href]="structure.symbol" [attr.width]="structure.width" [attr.height]="structure.height" [attr.transform]="structure.transform" />
        }
      </g>
      <g class="accretions">
        @for (addition of additions; track addition) { <path [attr.d]="addition" /> }
      </g>
      <g class="details">
        @for (vat of vats; track $index) {
          <use href="#industrial-vat" [attr.x]="vat.x" [attr.y]="vat.y" [attr.width]="vat.size" [attr.height]="vat.size" />
        }
        @for (machine of machines; track $index) {
          <use href="#industrial-machine" width="14" height="18" [attr.transform]="machine" />
        }
        @for (offset of surveyOffsets; track offset) {
          <path [attr.d]="'M' + offset + ' 8V12 M' + offset + ' 498V502'" />
        }
      </g>
      <g class="radar" transform="translate(428 55)">
        <circle r="28" /><circle r="23" /><circle r="15" /><circle r="7" />
        <path d="M-32 0H32 M0-32V32 M-20-20 20 20 M-20 20 20-20 M0 0 12-20 M0 0 20-12 M-28-6V-17H-17 M17 28H28V17" />
        <path d="M-10-25-8-21 M10-25 8-21 M25-10 21-8 M25 10 21 8 M10 25 8 21 M-10 25-8 21 M-25 10-21 8 M-25-10-21-8" />
        <circle cx="11" cy="-13" r="2" /><circle cx="-16" cy="8" r="2" />
      </g>
    </svg>
  `,
  styles: `
    :host { position: absolute; inset: 0; display: block; pointer-events: none; color: var(--amber, #d6a64b); }
    svg { display: block; width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: .8; }
    .grid { opacity: .2; }
    .boundary { opacity: .2; stroke-width: .6; }
    .districts { opacity: .3; stroke-width: .7; stroke-linejoin: bevel; }
    .artery-bed { stroke: #020502; stroke-width: 16; }
    .artery-edge { stroke-width: 13; opacity: .5; }
    .artery-inner { stroke: #020502; stroke-width: 10; }
    .artery-axis { stroke-width: .6; stroke-dasharray: 3 4; opacity: .4; }
    .pipes { opacity: .35; stroke-width: .8; stroke-linejoin: miter; }
    .structures { opacity: .5; stroke-width: .8; }
    .accretions { opacity: .45; stroke-width: .65; }
    .details { opacity: .4; stroke-width: .6; }
    .radar { opacity: .4; stroke-width: .8; }
  `,
})
export class IndustrialSchematic {
  protected readonly machineOffsets = [6, 27];
  protected readonly finOffsets = Array.from({ length: 12 }, (_, index) => 10 + index * 4);
  protected readonly bayOffsets = [5, 24, 43];
  protected readonly surveyOffsets = Array.from({ length: 23 }, (_, index) => 20 + index * 20);

  protected readonly districtFootprints = [
    'M18 24H85L108 47V84L78 108H19V75L12 68Z',
    'M120 16H178V32H204L218 61 199 95H158L132 75 119 43Z',
    'M259 13H306V32H337L355 49V102L326 126H280L254 100V58L245 47Z',
    'M385 102H443L468 123V191L451 209H410V192H379L363 168V128Z',
    'M149 133 176 115 205 125 231 157 215 198 180 216 146 199 128 166Z',
    'M276 160 301 139 339 149 355 179 344 209 301 221 269 196Z',
    'M91 245 116 226 157 232 178 261 166 293 132 312 99 297 81 273Z',
    'M230 258 265 235 299 246 319 279 302 314 274 331 239 308 222 282Z',
    'M359 256 384 239H420L444 260V300L425 323H392L365 302Z',
    'M18 337 56 319 83 331 94 355 80 385 48 399 21 380Z',
    'M135 365 174 341 202 354 220 389 200 420 166 433 137 410 122 383Z',
    'M259 354 283 337 316 349 329 377 308 399 278 395 255 376Z',
    'M19 445 51 422 83 431 100 458 88 488H28Z',
    'M211 447 241 424 276 438 285 471 262 498H220L202 476Z',
    'M395 365H429L449 387V424L464 440V485H407L389 467V425L379 410Z'
  ];

  protected readonly arterialRoutes = [
    'M-12 139H57Q72 139 84 125L106 101Q117 91 135 99L197 124Q218 133 230 114L249 82V-12',
    'M230 114 242 165Q246 181 234 198L207 231Q196 245 199 265L212 324Q216 342 203 354L174 380Q163 392 164 410V520',
    'M484 224H401Q388 224 375 230L325 250Q312 256 299 248L259 225Q244 216 234 198',
    'M-12 417H61Q78 417 91 406L119 381Q132 370 148 374L174 380',
    'M212 324 254 339Q269 344 284 334L328 306Q342 297 356 308L404 346Q416 356 436 354H490',
    'M284 334 305 421Q309 440 328 448L377 469Q389 474 388 493V520'
  ];

  protected readonly structures = [
    { symbol:'#industrial-bays',width:58,height:67,transform:'translate(29 30) rotate(4 29 33)' },
    { symbol:'#industrial-cooling',width:34,height:65,transform:'translate(146 25) rotate(-17 17 32)' },
    { symbol:'#industrial-factory',width:69,height:81,transform:'translate(271 30) rotate(0)' },
    { symbol:'#industrial-bays',width:51,height:86,transform:'translate(396 113) rotate(8 25 43)' },
    { symbol:'#industrial-machine',width:28,height:45,transform:'translate(307 163) rotate(37 14 22)' },
    { symbol:'#industrial-refinery',width:45,height:56,transform:'translate(105 242) rotate(-24 22 28)' },
    { symbol:'#industrial-cooling',width:49,height:70,transform:'translate(243 252) rotate(-31 24 35)' },
    { symbol:'#industrial-bays',width:38,height:55,transform:'translate(384 253) rotate(-8 19 27)' },
    { symbol:'#industrial-factory',width:43,height:55,transform:'translate(36 332) rotate(26 21 27)' },
    { symbol:'#industrial-cooling',width:35,height:63,transform:'translate(150 360) rotate(-36 17 31)' },
    { symbol:'#industrial-refinery',width:41,height:45,transform:'translate(270 346) rotate(21 20 22)' },
    { symbol:'#industrial-machine',width:29,height:38,transform:'translate(344 400) rotate(28)' },
    { symbol:'#industrial-bays',width:43,height:63,transform:'translate(37 434) rotate(-12 21 31)' },
    { symbol:'#industrial-factory',width:48,height:62,transform:'translate(220 435) rotate(19 24 31)' },
    { symbol:'#industrial-cooling',width:31,height:91,transform:'translate(408 384) rotate(-4 15 45)' }
  ];

  protected readonly vats = [
    {x:23,y:162,size:52},{x:70,y:175,size:31},{x:56,y:145,size:24},
    {x:154,y:137,size:49},{x:177,y:175,size:29},{x:139,y:181,size:23},
    {x:285,y:74,size:34},{x:334,y:119,size:20},
    {x:18,y:293,size:25},{x:51,y:294,size:16},
    {x:334,y:350,size:27},{x:360,y:340,size:17},{x:368,y:363,size:29},
    {x:95,y:451,size:42},{x:128,y:478,size:19},{x:111,y:421,size:24},
    {x:308,y:468,size:24},{x:332,y:480,size:15}
  ];

  protected readonly additions = [
    'M87 35H101V58H94V75H80 M99 45H112V67H101 M128 28 117 32 124 59 137 55',
    'M180 36H198V46H207V67H194V79H181 M181 42H193V62H184',
    'M341 42H355V59H363V80H347 M347 87H368V107H349 M351 92H362V103H354',
    'M25 165H12V188H24 M65 191 80 206 70 217 57 204 M23 218H47V229H19V245',
    'M191 148 211 135 223 149 205 161 M201 187 220 198 214 210 194 202',
    'M365 130H381V145H369V161H380 M447 150H461V170H450 M424 201V216H443V197',
    'M88 257H72V273H83 M113 306 105 323 121 330 130 313 M155 288 173 302 163 316 148 302',
    'M228 274H215V292H234 M286 246 292 230 307 237 301 255 M294 305 310 317 301 331 286 320',
    'M425 274H458V285H442V299H425 M451 285V315H466V325H435V310 M365 263 350 269 355 282 372 277',
    'M80 343 103 333 109 349 91 357 M26 374 10 384 21 401 42 391',
    'M147 411 133 427 145 439 160 426 M194 391 215 403 207 419 190 410',
    'M278 393V409H293V395 M310 372H337V386H320 M345 407 330 416 339 432 350 425',
    'M405 421H393V440H406 M438 451H458V468H440 M391 465H374V488H395',
    'M239 438 248 417 262 423 255 443 M218 475 196 485 204 499 226 489',
    'M69 439 79 422 94 428 85 449 M35 485V499H60V488'
  ];

  protected readonly machines = [
    'translate(113 16) rotate(22)', 'translate(186 16) rotate(10)',
    'translate(354 32) rotate(-12)', 'translate(358 88) rotate(31)',
    'translate(100 155) rotate(28)', 'translate(117 189) rotate(-36)',
    'translate(270 146) rotate(-28)', 'translate(293 129) rotate(12)',
    'translate(441 354) rotate(13)', 'translate(457 376) rotate(-11)',
    'translate(185 436) rotate(31)', 'translate(149 456) rotate(15)'
  ];

  protected readonly pipeRoutes = [
    'M3 118H43L70 96V81 M3 122H46L74 98V81 M3 126H49L78 100V81',
    'M88 18 105 5H214V37 M91 21 108 9H210V40 M94 24 111 13H206V43',
    'M228 0V47L247 69V108 M232 0V45L251 67V112 M236 0V43L255 65V116',
    'M319 14V4H376V89L354 112V139 M323 18V8H372V87L350 110V136',
    'M407 195V214L347 238H324L298 222 M411 195V218L349 242H321L295 226',
    'M47 196V216L65 233V301L52 315 M51 196V214L69 231V303L55 319',
    'M168 194 188 214V253L175 277 M172 191 192 211V255L179 280',
    'M19 310V328L6 344V404H30 M23 310V330L10 346V400H33',
    'M286 317 297 340 324 348 344 332H365 M290 315 300 337 323 344 342 328H369',
    'M446 273H476V338L455 357V407 M449 277H472V336L451 355V411',
    'M97 373 113 394V429L98 442 M101 371 117 392V431L102 445',
    'M180 408 193 431V467L179 484V510 M184 406 197 429V469L183 486V510',
    'M267 483H299L316 457H348L373 481V510 M269 487H301L318 461H346L369 483V510',
    'M421 485V500H465V451 M425 485V496H461V448'
  ];

  protected readonly junctions = [
    'translate(26 117)', 'translate(222 31) rotate(90)',
    'translate(329 3)', 'translate(46 203) rotate(90)',
    'translate(350 234) rotate(-22)', 'translate(182 231) rotate(90)',
    'translate(3 368) rotate(90)', 'translate(330 328)',
    'translate(106 409) rotate(90)', 'translate(185 448) rotate(90)',
    'translate(326 453)', 'translate(452 472) rotate(90)'
  ];
}