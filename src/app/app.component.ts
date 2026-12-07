import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterOutlet } from '@angular/router';

import { AuthService } from './auth.service';

interface CloudLayer {
  cover: string;
  base: number | null;
}

interface TafForecast {
  timeFrom: number | null;
  timeTo: number | null;
  timeBec: number | null;
  fcstChange: string | null;
  probability: number | null;
  wdir: number | null;
  wspeed: number | null;
  wgust: number | null;
  wxString: string | null;
  visib: number | null;
  fltCat: string | null;
  clouds: CloudLayer[];
}

interface MetarReport {
  obsTime: number;
  rawOb: string;
  temp: number | null;
  dewp: number | null;
  wdir: number | null;
  wspeed: number | null;
  wgust: number | null;
  visib: number | null;
  altimInHg: number | null;
  wxString: string | null;
  fltCat: string | null;
  clouds: CloudLayer[];
}

interface TafReport {
  validTimeFrom: number;
  validTimeTo: number;
  rawTAF: string;
  fcsts: TafForecast[];
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterOutlet],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent {
  readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  isWeatherOpen = false;
  weatherLoading = false;
  metar: MetarReport | null = null;
  taf: TafReport | null = null;
  metarError: string | null = null;
  tafError: string | null = null;

  openWeatherPanel(): void {
    this.isWeatherOpen = true;
    void this.refreshWeather();
  }

  closeWeatherPanel(): void {
    this.isWeatherOpen = false;
  }

  async refreshWeather(): Promise<void> {
    this.weatherLoading = true;
    this.metarError = null;
    this.tafError = null;

    await Promise.all([
      this.loadMetar(),
      this.loadTaf()
    ]);

    this.weatherLoading = false;
  }

  formatEasternTime(epochSeconds: number): string {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short'
    }).format(new Date(epochSeconds * 1000));
  }

  async logout(): Promise<void> {
    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include'
      });
      if (!response.ok) {
        console.error('Server session revocation failed:', response.status);
      }
    } catch (error: unknown) {
      console.error('Server logout request failed:', error);
    }

    this.authService.logout();
    await this.router.navigateByUrl('/');
  }

  getMetarSummary(): string[] {
    if (!this.metar) return [];
    const summary: string[] = [];

    const wind = this.formatWind(this.metar.wdir, this.metar.wspeed, this.metar.wgust);
    summary.push(wind ? `Wind: ${wind}.` : 'Wind: no wind data reported.');

    if (this.metar.visib !== null) {
      const visibility = this.metar.visib >= 10 ? '10 miles or more' : `${this.formatNumber(this.metar.visib)} mile${this.metar.visib === 1 ? '' : 's'}`;
      summary.push(`Visibility: ${visibility}.`);
    } else {
      summary.push('Visibility: not reported.');
    }

    if (this.metar.temp !== null || this.metar.dewp !== null) {
      const temperature = this.metar.temp !== null ? `${this.formatNumber(this.metar.temp)}°C (${this.celsiusToFahrenheit(this.metar.temp)}°F)` : 'not reported';
      const dewPoint = this.metar.dewp !== null ? `${this.formatNumber(this.metar.dewp)}°C (${this.celsiusToFahrenheit(this.metar.dewp)}°F)` : 'not reported';
      summary.push(`Temperature: ${temperature}; dew point: ${dewPoint}.`);
    }

    const clouds = this.formatClouds(this.metar.clouds);
    summary.push(clouds ? `Clouds: ${clouds}.` : 'Clouds: clear or not reported.');

    if (this.metar.altimInHg !== null) {
      summary.push(`Pressure: ${this.formatNumber(this.metar.altimInHg)} inches of mercury.`);
    }

    if (this.metar.wxString) {
      summary.push(`Weather: ${this.translateWeather(this.metar.wxString)}.`);
    }

    if (this.metar.fltCat) {
      summary.push(`Flight category: ${this.formatFlightCategory(this.metar.fltCat)}.`);
    }

    return summary;
  }

  getTafSummary(forecast: TafForecast): string[] {
    const summary: string[] = [];
    const wind = this.formatWind(forecast.wdir, forecast.wspeed, forecast.wgust);
    summary.push(wind ? `Wind: ${wind}.` : 'Wind: no wind data reported.');

    if (forecast.visib !== null) {
      const visibility = forecast.visib >= 10 ? '10 miles or more' : `${this.formatNumber(forecast.visib)} mile${forecast.visib === 1 ? '' : 's'}`;
      summary.push(`Visibility: ${visibility}.`);
    }

    if (forecast.wxString) {
      summary.push(`Weather: ${this.translateWeather(forecast.wxString)}.`);
    }

    const clouds = this.formatClouds(forecast.clouds);
    summary.push(clouds ? `Clouds: ${clouds}.` : 'Clouds: clear or not reported.');

    if (forecast.fltCat) {
      summary.push(`Flight category: ${this.formatFlightCategory(forecast.fltCat)}.`);
    }

    if (forecast.probability !== null) {
      summary.push(`Probability: ${forecast.probability}%.`);
    }

    return summary;
  }

  formatTafPeriod(forecast: TafForecast): string {
    const start = forecast.timeFrom ? this.formatEasternTime(forecast.timeFrom) : 'Time not specified';
    const end = forecast.timeTo ? this.formatEasternTime(forecast.timeTo) : 'Time not specified';
    const change = forecast.fcstChange ? ` · ${forecast.fcstChange}` : '';
    return `${start} – ${end}${change}`;
  }

  private async loadMetar(): Promise<void> {
    try {
      const report = await this.fetchWeatherReport('metar');
      if (report === null) {
        this.metar = null;
        return;
      }
      if (typeof report !== 'object' || !('obsTime' in report) || typeof report.obsTime !== 'number' || !('rawOb' in report) || typeof report.rawOb !== 'string') {
        throw new Error('Weather API returned an invalid METAR record');
      }

      const record = report as Record<string, unknown>;
      this.metar = {
        obsTime: record['obsTime'] as number,
        rawOb: record['rawOb'] as string,
        temp: this.optionalNumber(record['temp']),
        dewp: this.optionalNumber(record['dewp']),
        wdir: this.optionalNumber(record['wdir'] ?? record['windDir']),
        wspeed: this.optionalNumber(record['wspeed'] ?? record['windSpeedKt']),
        wgust: this.optionalNumber(record['wgust'] ?? record['windGustKt']),
        visib: this.optionalNumber(record['visib']),
        altimInHg: this.optionalNumber(record['altim'] ?? record['altimInHg']),
        wxString: this.optionalString(record['wxString']),
        fltCat: this.optionalString(record['fltCat']),
        clouds: this.parseClouds(record['clouds'])
      };
    } catch (error: unknown) {
      console.error('KIPT METAR request failed:', error);
      this.metar = null;
      this.metarError = 'METAR data is temporarily unavailable.';
    }
  }

  private async loadTaf(): Promise<void> {
    try {
      const report = await this.fetchWeatherReport('taf');
      if (report === null) {
        this.taf = null;
        return;
      }
      if (typeof report !== 'object' || !('validTimeFrom' in report) || typeof report.validTimeFrom !== 'number' || !('validTimeTo' in report) || typeof report.validTimeTo !== 'number' || !('rawTAF' in report) || typeof report.rawTAF !== 'string') {
        throw new Error('Weather API returned an invalid TAF record');
      }

      const record = report as Record<string, unknown>;
      const rawForecasts = Array.isArray(record['fcsts']) ? record['fcsts'] : [];
      const fcsts = rawForecasts
        .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
        .map((item): TafForecast => ({
          timeFrom: this.optionalNumber(item['timeFrom']),
          timeTo: this.optionalNumber(item['timeTo']),
          timeBec: this.optionalNumber(item['timeBec']),
          fcstChange: this.optionalString(item['fcstChange']),
          probability: this.optionalNumber(item['probability']),
          wdir: this.optionalNumber(item['wdir']),
          wspeed: this.optionalNumber(item['wspeed']),
          wgust: this.optionalNumber(item['wgust']),
          wxString: this.optionalString(item['wxString']),
          visib: this.optionalNumber(item['visib']),
          fltCat: this.optionalString(item['fltCat']),
          clouds: this.parseClouds(item['clouds'])
        }));

      this.taf = {
        validTimeFrom: record['validTimeFrom'] as number,
        validTimeTo: record['validTimeTo'] as number,
        rawTAF: record['rawTAF'] as string,
        fcsts
      };
    } catch (error: unknown) {
      console.error('KIPT TAF request failed:', error);
      this.taf = null;
      this.tafError = 'TAF data is temporarily unavailable.';
    }
  }

  private async fetchWeatherReport(product: 'metar' | 'taf'): Promise<unknown | null> {
    const response = await fetch(`/api/weather/${product}`, {
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) {
      throw new Error(`Weather API returned HTTP ${response.status}`);
    }

    const reports: unknown = await response.json();
    if (!Array.isArray(reports)) {
      throw new Error('Weather API returned an invalid response');
    }

    return reports.find((report: unknown) =>
      typeof report === 'object' && report !== null &&
      'icaoId' in report && report.icaoId === 'KIPT'
    ) ?? null;
  }

  private parseClouds(value: unknown): CloudLayer[] {
    if (!Array.isArray(value)) return [];
    return value
      .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
      .map((item) => ({
        cover: this.optionalString(item['cover']) ?? '',
        base: this.optionalNumber(item['base'])
      }))
      .filter((item) => item.cover !== '' || item.base !== null);
  }

  private optionalNumber(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  private optionalString(value: unknown): string | null {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }

  private formatNumber(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
  }

  private celsiusToFahrenheit(value: number): string {
    return this.formatNumber(Math.round((value * 9 / 5 + 32) * 10) / 10);
  }

  private formatWind(direction: number | null, speed: number | null, gust: number | null): string | null {
    if (speed === null) return null;
    if (speed === 0) return 'calm';

    const heading = direction !== null ? this.compassDirection(direction) : 'variable';
    const gustText = gust !== null && gust > speed ? `, gusting to ${this.formatNumber(gust)} knots` : '';
    return `${heading}${direction !== null ? ` (${direction}°)` : ''} at ${this.formatNumber(speed)} knots${gustText}`;
  }

  private compassDirection(degrees: number): string {
    const directions = ['north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast', 'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest'];
    return directions[Math.round(degrees / 22.5) % 16];
  }

  private formatClouds(clouds: CloudLayer[]): string | null {
    if (clouds.length === 0) return null;
    return clouds.map((cloud) => {
      const name = ({ CLR: 'clear', SKC: 'clear', FEW: 'few clouds', SCT: 'scattered clouds', BKN: 'broken clouds', OVC: 'overcast' } as Record<string, string>)[cloud.cover.toUpperCase()] ?? cloud.cover;
      return cloud.base !== null ? `${name} at ${this.formatNumber(cloud.base)} feet` : name;
    }).join(', ');
  }

  private formatFlightCategory(category: string): string {
    return ({ VFR: 'VFR — good flying conditions', MVFR: 'MVFR — marginal visual conditions', IFR: 'IFR — instrument conditions', LIFR: 'LIFR — low instrument conditions' } as Record<string, string>)[category.toUpperCase()] ?? category;
  }

  private translateWeather(code: string): string {
    const translations: Record<string, string> = {
      '-RA': 'light rain', '+RA': 'heavy rain', 'RA': 'rain', '-SN': 'light snow', '+SN': 'heavy snow', 'SN': 'snow', 'BR': 'mist', 'FG': 'fog', 'HZ': 'haze', 'TS': 'thunderstorms', 'DZ': 'drizzle', 'VCTS': 'thunderstorms nearby', 'SHRA': 'rain showers'
    };
    return code.split(/\s+/).map((part) => translations[part] ?? part).join(', ');
  }
}
