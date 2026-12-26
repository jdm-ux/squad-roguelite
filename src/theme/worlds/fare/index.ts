import type { WorldTheme } from '../../types';
import hub from './art/hub.webp';
import frames from './art/sheet.json';
import sheet from './art/sheet.webp';
import title from './art/title.webp';
import strings from './strings.json';
import theme from './theme.json';
import './fare.css';

export const fare = { id: 'fare', ...theme, strings, art: { sheet, frames, title, hub } } as WorldTheme;
