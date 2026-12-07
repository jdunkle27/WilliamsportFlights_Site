import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterOutlet } from '@angular/router';

import { AuthService } from './auth.service';

interface MetarReport {
  obsTime: number;
  rawOb: string;
}

interface TafReport {
  validTimeFrom: number;
  validTimeTo: number;
  rawTAF: string;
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

  private async loadMetar(): Promise<void> {
    try {
      const report = await this.fetchWeatherReport('metar');
      if (report === null) {
        this.metar = null;
        return;
      }
      if (typeof report !== 'object' ||
          !('obsTime' in report) || typeof report.obsTime !== 'number' ||
          !('rawOb' in report) || typeof report.rawOb !== 'string') {
        throw new Error('Weather API returned an invalid METAR record');
      }
      this.metar = { obsTime: report.obsTime, rawOb: report.rawOb };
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
      if (typeof report !== 'object' ||
          !('validTimeFrom' in report) || typeof report.validTimeFrom !== 'number' ||
          !('validTimeTo' in report) || typeof report.validTimeTo !== 'number' ||
          !('rawTAF' in report) || typeof report.rawTAF !== 'string') {
        throw new Error('Weather API returned an invalid TAF record');
      }
      this.taf = {
        validTimeFrom: report.validTimeFrom,
        validTimeTo: report.validTimeTo,
        rawTAF: report.rawTAF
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
}
