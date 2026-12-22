import { Pipe, PipeTransform } from '@angular/core';
import { I18nService } from '../services/i18n.service';
import { DateUtils } from '../utils/date-utils';

@Pipe({ name: 'timeFormat', pure: false })
export class TimeFormatPipe implements PipeTransform {
  private lastKey = '';
  private lastResult = '';

  constructor(private i18n: I18nService) {}

  transform(value: string, eventDate?: string, eventType?: 'qualifying' | 'sprint' | 'race'): string {
    if (!value) return 'TBD';

    const locale = this.i18n.locale;
    const key = `${value}|${eventDate ?? ''}|${eventType ?? ''}|${locale}`;
    if (key === this.lastKey) {
      return this.lastResult;
    }

    const baseDate = DateUtils.buildLocalDateTime('2000-01-01', value);
    const timeString = baseDate
      ? new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(baseDate)
      : value;

    let result = timeString;
    if (eventDate && eventType) {
      const eventDateObj = DateUtils.parseLocalYyyyMmDd(eventDate);
      if (eventDateObj) {
        const dayOffset = eventType === 'race' ? 0 : -1;
        const eventDay = new Date(eventDateObj);
        eventDay.setDate(eventDay.getDate() + dayOffset);
        const dayName = eventDay.toLocaleDateString(locale, { weekday: 'short' });
        result = `${dayName} ${timeString}`;
      }
    }

    this.lastKey = key;
    this.lastResult = result;
    return result;
  }
}
