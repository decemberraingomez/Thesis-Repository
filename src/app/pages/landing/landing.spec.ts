/**
 * Author: December Rain Gomez
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL, ThesisStatusSummary } from '../../services/thesis.service';
import { Landing } from './landing';

const sampleSummary: ThesisStatusSummary = {
  total: 10,
  statuses: [
    { status: 'Under Review', count: 2 },
    { status: 'Approved', count: 3 },
    { status: 'Published', count: 3 },
    { status: 'Archived', count: 2 },
  ],
};

const renderLanding = () => {
  TestBed.configureTestingModule({
    imports: [Landing],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });

  const fixture = TestBed.createComponent(Landing);
  const http = TestBed.inject(HttpTestingController);
  fixture.detectChanges();

  return { fixture, http, host: fixture.nativeElement as HTMLElement };
};

describe('Landing status summary', () => {
  it('shows a loading message until the summary arrives', () => {
    const { http, host } = renderLanding();

    expect(host.querySelector('.stats__message')?.textContent).toContain('Loading');

    http.expectOne(`${API_BASE_URL}/theses/summary`).flush(sampleSummary);
    http.verify();
  });

  it('shows the record total and a count for each status', () => {
    const { fixture, http, host } = renderLanding();

    http.expectOne(`${API_BASE_URL}/theses/summary`).flush(sampleSummary);
    fixture.detectChanges();

    const stats = Array.from(host.querySelectorAll('.stat')).map((stat) => ({
      value: stat.querySelector('.stat__value')?.textContent?.trim(),
      label: stat.querySelector('.stat__label')?.textContent?.trim(),
    }));

    expect(stats).toEqual([
      { value: '10', label: 'Records' },
      { value: '2', label: 'Under Review' },
      { value: '3', label: 'Approved' },
      { value: '3', label: 'Published' },
      { value: '2', label: 'Archived' },
    ]);
    expect(host.querySelector('.stats__message')).toBeNull();
    http.verify();
  });

  it('shows an unavailable message when the summary request fails', () => {
    const { fixture, http, host } = renderLanding();

    http
      .expectOne(`${API_BASE_URL}/theses/summary`)
      .flush({ message: 'Internal server error' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(host.querySelector('.stats__message')?.textContent).toContain('unavailable');
    expect(host.querySelectorAll('.stat').length).toBe(0);
    http.verify();
  });
});
