import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { AuthService } from './auth.service';

interface HistoryObservation {
  observationId: number;
  icaoHex: string;
  tailNum: string | null;
  flightId: number | null;
  observationTime: string;
  latitude: number;
  longitude: number;
  altitude: number | null;
  velocity: number | null;
}

interface HistoryAircraft {
  aircraftId: number;
  icaoHex: string;
  tailNum: string | null;
  observationCount: number;
}

interface HistoryFlight {
  flightId: number | null;
  observationCount: number;
  lastObserved: string | null;
}

@Component({
  selector: 'app-historical-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './historical-page.component.html',
  styleUrls: ['./historical-page.component.css']
})
export class HistoricalPageComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  aircraft: HistoryAircraft[] = [];
  flights: HistoryFlight[] = [];
  observations: HistoryObservation[] = [];
  selectedAircraft: HistoryAircraft | null = null;
  selectedFlight: HistoryFlight | null = null;
  view: 'aircraft' | 'flights' | 'observations' = 'aircraft';
  searchTerm = '';
  loading = false;
  errorMessage = '';

  get signedInProvider(): string {
    return this.authService.getProviderName();
  }

  ngOnInit(): void {
    void this.loadAircraft();
  }

  search(): void {
    void this.loadAircraft();
  }

  selectAircraft(aircraft: HistoryAircraft): void {
    this.selectedAircraft = aircraft;
    this.selectedFlight = null;
    this.flights = [];
    this.observations = [];
    this.view = 'flights';
    void this.loadFlights();
  }

  selectFlight(flight: HistoryFlight): void {
    this.selectedFlight = flight;
    this.observations = [];
    this.view = 'observations';
    void this.loadObservations();
  }

  backToAircraft(): void {
    this.view = 'aircraft';
    this.selectedAircraft = null;
    this.selectedFlight = null;
    this.flights = [];
    this.observations = [];
  }

  backToFlights(): void {
    this.view = 'flights';
    this.selectedFlight = null;
    this.observations = [];
  }

  private async loadAircraft(): Promise<void> {
    const params = new URLSearchParams();
    const query = this.searchTerm.trim();
    if (query) {
      params.set('q', query);
    }
    const queryString = params.toString();
    const result = await this.requestHistory<{ aircraft: HistoryAircraft[] }>(
      `/api/history/aircraft${queryString ? `?${queryString}` : ''}`
    );
    if (result) {
      this.aircraft = result.aircraft;
    }
  }

  private async loadFlights(): Promise<void> {
    if (!this.selectedAircraft) {
      return;
    }
    const result = await this.requestHistory<{ flights: HistoryFlight[] }>(
      `/api/history/aircraft/${this.selectedAircraft.aircraftId}/flights`
    );
    if (result) {
      this.flights = result.flights;
    }
  }

  private async loadObservations(): Promise<void> {
    if (!this.selectedAircraft || !this.selectedFlight) {
      return;
    }
    const flightId = this.selectedFlight.flightId ?? 'unassigned';
    const result = await this.requestHistory<{ observations: HistoryObservation[] }>(
      `/api/history/aircraft/${this.selectedAircraft.aircraftId}/flights/${flightId}/observations`
    );
    if (result) {
      this.observations = result.observations;
    }
  }

  private async requestHistory<T>(url: string): Promise<T | null> {
    this.loading = true;
    this.errorMessage = '';
    try {
      const response = await fetch(url, { credentials: 'include' });
      if (response.status === 401) {
        this.authService.logout();
        await this.router.navigateByUrl('/login');
        return null;
      }
      if (!response.ok) {
        throw new Error('Historical data is unavailable');
      }
      return await response.json() as T;
    } catch (error: unknown) {
      console.error('Historical data request failed:', error);
      this.errorMessage = 'Could not load historical flight data. Check the database connection and try again.';
      return null;
    } finally {
      this.loading = false;
    }
  }
}
