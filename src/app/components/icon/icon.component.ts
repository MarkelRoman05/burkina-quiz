import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconName } from '../../models/game.models';

@Component({
  selector: 'bq-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
      @switch (name()) {
        @case ('bolt') {
          <path fill="currentColor" d="M13 2 4 14h7l-1 8 10-12h-7l0-8z" />
        }
        @case ('user') {
          <circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2.2" />
          <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
        }
        @case ('help') {
          <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2.2" />
          <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          <circle cx="12" cy="17.5" r="1" fill="currentColor" />
        }
        @case ('play') {
          <path fill="currentColor" d="M7 5.5v13l11-6.5-11-6.5z" />
        }
        @case ('copy') {
          <rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2.2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
        }
        @case ('shuffle') {
          <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('lock') {
          <rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2.2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
        }
        @case ('trophy') {
          <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('ball') {
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" />
          <polygon points="12,7 16,10 14.5,15 9.5,15 8,10" fill="none" stroke="currentColor" stroke-width="2" />
        }
        @case ('globe') {
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" />
          <ellipse cx="12" cy="12" rx="4" ry="9" fill="none" stroke="currentColor" stroke-width="2" />
          <path d="M3 12h18" fill="none" stroke="currentColor" stroke-width="2" />
        }
        @case ('columns') {
          <path d="M3 9l9-5 9 5H3zM4 20h16M6 9v11M10 9v11M14 9v11M18 9v11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        }
        @case ('logout') {
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('soundOn') {
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
        }
        @case ('soundOff') {
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
          <line x1="23" y1="9" x2="17" y2="15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          <line x1="17" y1="9" x2="23" y2="15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
        }
        @case ('share') {
          <circle cx="18" cy="5" r="3" fill="none" stroke="currentColor" stroke-width="2.2" />
          <circle cx="6" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2.2" />
          <circle cx="18" cy="19" r="3" fill="none" stroke="currentColor" stroke-width="2.2" />
          <line x1="8.6" y1="13.5" x2="15.4" y2="17.5" stroke="currentColor" stroke-width="2.2" />
          <line x1="15.4" y1="6.5" x2="8.6" y2="10.5" stroke="currentColor" stroke-width="2.2" />
        }
        @case ('edit') {
          <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('games') {
          <rect x="3" y="3" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="2.2" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="2.2" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="2.2" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="2.2" />
        }
        @case ('cross') {
          <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
        }
        @case ('check') {
          <path d="M5 13l4 4L19 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('alert') {
          <path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('info') {
          <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2.2" />
          <path d="M12 11v5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          <circle cx="12" cy="7.8" r="1.1" fill="currentColor" />
        }
        @case ('plug') {
          <path d="M12 22v-5M9 8V2M15 8V2M18 8v5a6 6 0 0 1-12 0V8h12Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('users') {
          <circle cx="9" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="2.1" />
          <path d="M2.5 19.5c0-3.3 2.9-5.8 6.5-5.8s6.5 2.5 6.5 5.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" />
          <circle cx="16.5" cy="9" r="2.6" fill="none" stroke="currentColor" stroke-width="2" />
          <path d="M16.5 14.3c2.5.3 4.8 2 5 4.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        }
        @case ('crown') {
          <path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" />
        }
        @case ('film') {
          <rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2" />
          <path d="M7 5v14M17 5v14M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4" fill="none" stroke="currentColor" stroke-width="2" />
        }
        @case ('music') {
          <path d="M9 18V5l12-2v13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="6" cy="18" r="3" fill="none" stroke="currentColor" stroke-width="2.1" />
          <circle cx="18" cy="16" r="3" fill="none" stroke="currentColor" stroke-width="2.1" />
        }
        @case ('flask') {
          <path d="M9 3h6M10 3v5.5L4.8 18a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 8.5V3" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M7.5 14.5h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        }
        @case ('book') {
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" />
          <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20" fill="none" stroke="currentColor" stroke-width="2" />
        }
        @case ('gamepad') {
          <rect x="2.5" y="7" width="19" height="10.5" rx="5" fill="none" stroke="currentColor" stroke-width="2.1" />
          <path d="M7.5 10.5v3.5M5.8 12.25h3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          <circle cx="15.5" cy="11.2" r="1" fill="currentColor" />
          <circle cx="17.8" cy="13.2" r="1" fill="currentColor" />
        }
        @case ('half') {
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.1" />
          <path d="M12 3a9 9 0 0 0 0 18V3Z" fill="currentColor" />
        }
        @case ('list') {
          <path d="M9 6h11M9 12h11M9 18h11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          <circle cx="4.5" cy="6" r="1.2" fill="currentColor" />
          <circle cx="4.5" cy="12" r="1.2" fill="currentColor" />
          <circle cx="4.5" cy="18" r="1.2" fill="currentColor" />
        }
        @case ('clock') {
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.1" />
          <path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('gauge') {
          <path d="M5 17a8 8 0 1 1 14 0" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" />
          <path d="m12 14 4-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          <circle cx="12" cy="14" r="1.5" fill="currentColor" />
        }
        @case ('fastForward') {
          <path fill="currentColor" d="M4 6.5v11l7.5-5.5L4 6.5zm9 0v11l7.5-5.5L13 6.5z" />
        }
        @case ('tag') {
          <path d="M12.5 3H5a2 2 0 0 0-2 2v7.5l8.3 8.3a2 2 0 0 0 2.8 0l6.7-6.7a2 2 0 0 0 0-2.8L12.5 3Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" />
          <circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" />
        }
        @case ('arrowRight') {
          <path d="M5 12h14m-6-6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('more') {
          <circle cx="12" cy="5.5" r="1.7" fill="currentColor" />
          <circle cx="12" cy="12" r="1.7" fill="currentColor" />
          <circle cx="12" cy="18.5" r="1.7" fill="currentColor" />
        }
        @case ('swap') {
          <path d="M7 7h12m0 0-3.5-3.5M19 7l-3.5 3.5M17 17H5m0 0 3.5-3.5M5 17l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('download') {
          <path d="M12 4v11m0 0-4-4m4 4 4-4M4 19h16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
        }
        @default {
          <path fill="currentColor" d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5-4.8-4.6 6.6-.9L12 2.5z" />
        }
      }
    </svg>
  `
})
export class IconComponent {
  readonly name = input<IconName>('star');
}
