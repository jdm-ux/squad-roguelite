import type { WorldTheme } from '../../types';
import sheetData from './art/sheet.json';
import sheet from './art/sheet.png';
import title from './art/title.png';
import strings from './strings.json';
import theme from './theme.json';
import './salvage.css';

const { frames, spots } = sheetData;
export const salvage = { id: 'salvage', ...theme, strings, spots, art: { sheet, frames: { frames }, title } } as unknown as WorldTheme;
