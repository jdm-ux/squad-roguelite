import type { WorldTheme } from '../../types';
import frames from './art/sheet.json';
import sheet from './art/sheet.webp';
import title from './art/title.webp';
import strings from './strings.json';
import theme from './theme.json';
import './dance.css';

export const dance: WorldTheme = { id: 'dance', ...theme, strings, art: { sheet, frames, title } } as WorldTheme;
