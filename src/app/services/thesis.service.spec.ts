/**
 * Author: Jezreel M. Onos
 * Co-author: December Rain Gomez
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { Thesis } from '../models/thesis.model';
import {
  API_BASE_URL,
  resolveApiBaseUrl,
  ThesisInput,
  ThesisService,
  ThesisStatusSummary,
} from './thesis.service';

const sampleThesis: Thesis = {
  _id: '65f1d1f1f1f1f1f1f1f1f1f1',
  title: 'Automated Thesis Indexing',
  abstract: 'An indexing pipeline for institutional repositories.',
  authors: ['Jezreel Onos'],
  adviser: 'Engr. R. Santos',
  year: 2026,
  department: 'School of Information Technology',
  keywords: ['thesis indexing', 'search engine'],
  category: 'Software Engineering',
  status: 'Published',
  defenseDate: '2026-05-15T00:00:00.000Z',
};

const samplePayload: ThesisInput = {
  title: sampleThesis.title,
  abstract: sampleThesis.abstract,
  authors: sampleThesis.authors,
  adviser: sampleThesis.adviser,
  year: sampleThesis.year,
  department: sampleThesis.department,
  keywords: sampleThesis.keywords,
  category: sampleThesis.category,
  status: sampleThesis.status,
  defenseDate: sampleThesis.defenseDate as string,
};

describe('resolveApiBaseUrl', () => {
  const developmentApi = 'http://localhost:3000/api';
  const productionApi = 'https://thesis-repository.onrender.com/api';

  it('loads the development environment during tests', () => {
    expect(environment.production).toBe(false);
    expect(environment.apiBaseUrl).toBe(developmentApi);
    expect(environment.fallbackApiBaseUrl).toBe(developmentApi);
  });

  it('uses the configured development API URL and normalizes trailing slashes', () => {
    expect(resolveApiBaseUrl(developmentApi)).toBe(developmentApi);
    expect(resolveApiBaseUrl(`${developmentApi}/`)).toBe(developmentApi);
    expect(resolveApiBaseUrl(`${developmentApi}//`)).toBe(developmentApi);
    expect(API_BASE_URL).toBe(resolveApiBaseUrl(environment.apiBaseUrl));
  });

  it('normalizes the configured production API URL without browser hostname checks', () => {
    expect(resolveApiBaseUrl(productionApi)).toBe(productionApi);
    expect(resolveApiBaseUrl(`${productionApi}/`)).toBe(productionApi);
  });

  it('falls back to the environment fallback only when the configured URL is empty', () => {
    expect(resolveApiBaseUrl('')).toBe(environment.fallbackApiBaseUrl);
    expect(resolveApiBaseUrl('   ')).toBe(environment.fallbackApiBaseUrl);
  });
});

describe('ThesisService', () => {
  let service: ThesisService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(ThesisService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('fetches the thesis list from the internal API', () => {
    let result: Thesis[] = [];

    service.getTheses().subscribe((theses) => {
      result = theses;
    });

    const request = httpTesting.expectOne(`${API_BASE_URL}/theses`);
    expect(request.request.method).toBe('GET');
    request.flush([sampleThesis]);

    expect(result.length).toBe(1);
    expect(result[0].title).toBe(sampleThesis.title);
  });

  it('sends search, filter, and sort options as query parameters', () => {
    service
      .getTheses({
        search: 'indexing',
        category: 'Software Engineering',
        status: 'Published',
        sort: 'title',
      })
      .subscribe();

    const request = httpTesting.expectOne(
      (req) => req.url === `${API_BASE_URL}/theses` && req.params.get('search') === 'indexing'
    );

    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('category')).toBe('Software Engineering');
    expect(request.request.params.get('status')).toBe('Published');
    expect(request.request.params.get('sort')).toBe('title');
    request.flush([sampleThesis]);
  });

  it('omits empty search options from the query string', () => {
    service.getTheses({ search: '   ', sort: 'newest' }).subscribe();

    const request = httpTesting.expectOne(`${API_BASE_URL}/theses?sort=newest`);
    expect(request.request.params.has('search')).toBe(false);
    request.flush([]);
  });

  it('creates a thesis through POST /api/theses', () => {
    let created: Thesis | null = null;

    service.createThesis(samplePayload).subscribe((thesis) => {
      created = thesis;
    });

    const request = httpTesting.expectOne(`${API_BASE_URL}/theses`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(samplePayload);
    request.flush(sampleThesis, { status: 201, statusText: 'Created' });

    expect(created).not.toBeNull();
  });

  it('updates a thesis through PUT /api/theses/:id', () => {
    service.updateThesis(sampleThesis._id as string, samplePayload).subscribe();

    const request = httpTesting.expectOne(`${API_BASE_URL}/theses/${sampleThesis._id}`);
    expect(request.request.method).toBe('PUT');
    request.flush(sampleThesis);

    expect(request.request.body).toEqual(samplePayload);
  });

  it('deletes a thesis through DELETE /api/theses/:id', () => {
    let completed = false;

    service.deleteThesis(sampleThesis._id as string).subscribe({
      complete: () => {
        completed = true;
      },
    });

    const request = httpTesting.expectOne(`${API_BASE_URL}/theses/${sampleThesis._id}`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ message: 'Thesis deleted' }, { status: 200, statusText: 'OK' });

    expect(completed).toBe(true);
  });

  it('fetches the status summary from GET /api/theses/summary', () => {
    const summary: ThesisStatusSummary = {
      total: 3,
      statuses: [
        { status: 'Under Review', count: 1 },
        { status: 'Approved', count: 2 },
        { status: 'Published', count: 0 },
        { status: 'Archived', count: 0 },
      ],
    };
    let result: ThesisStatusSummary | null = null;

    service.getStatusSummary().subscribe((data) => {
      result = data;
    });

    const request = httpTesting.expectOne(`${API_BASE_URL}/theses/summary`);
    expect(request.request.method).toBe('GET');
    request.flush(summary);

    expect(result).toEqual(summary);
  });

  it('formats API validation errors for display', () => {
    let message = '';

    service.getThesis('missing').subscribe({
      error: (error: unknown) => {
        message = service.describeError(error);
      },
    });

    const request = httpTesting.expectOne(`${API_BASE_URL}/theses/missing`);
    request.flush(
      { message: 'Validation failed', errors: ['Title is required'] },
      { status: 400, statusText: 'Bad Request' }
    );

    expect(message).toContain('Validation failed');
    expect(message).toContain('Title is required');
  });
});
