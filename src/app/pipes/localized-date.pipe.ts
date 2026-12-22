import { Pipe, PipeTransform } from '@angular/core';
import { I18nService } from '../services/i18n.service';
import { DateUtils } from '../utils/date-utils';

type LocalizedDatePreset = 'date' | 'short' | 'datetime' | 'time';

@Pipe({
  name: 'localizedDate',
  standalone: true,
  pure: false
})
export class LocalizedDatePipe implements PipeTransform {
  private static formatterCache = new Map<string, Intl.DateTimeFormat>();
  private lastKey = '';
  private lastResult = '';

  constructor(private i18n: I18nService) {}

  transform(value: string | Date | null | undefined, preset: LocalizedDatePreset = 'short'): string {
    if (!value) return '';

    const locale = this.i18n.locale;
    const rawKey = value instanceof Date ? String(value.getTime()) : value;
    const cacheKey = `${rawKey}|${preset}|${locale}`;
    if (cacheKey === this.lastKey) {
      return this.lastResult;
    }

    const date = this.parseInput(value);
    if (!date || Number.isNaN(date.getTime())) return '';

    const fmtKey = `${locale}|${preset}`;
    let formatter = LocalizedDatePipe.formatterCache.get(fmtKey);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat(locale, this.getOptions(preset));
      LocalizedDatePipe.formatterCache.set(fmtKey, formatter);
    }

    this.lastKey = cacheKey;
    this.lastResult = formatter.format(date);
    return this.lastResult;
  }

  private parseInput(value: string | Date): Date | null {
    if (value instanceof Date) return value;

    const localDate = DateUtils.parseLocalYyyyMmDd(value);
    if (localDate) return localDate;

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private getOptions(preset: LocalizedDatePreset): Intl.DateTimeFormatOptions {
    switch (preset) {
      case 'date':
        return { day: '2-digit', month: '2-digit', year: 'numeric' };
      case 'datetime':
        return { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' };
      case 'time':
        return { hour: '2-digit', minute: '2-digit' };
      case 'short':
      default:
        return { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' };
    }
  }
}
