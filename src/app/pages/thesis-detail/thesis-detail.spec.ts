/**
 * Author: Jezreel M. Onos
 * Co-author: December Rain Gomez
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Thesis } from '../../models/thesis.model';
import {
  AUTH_TOKEN_STORAGE_KEY,
  AUTH_USER_STORAGE_KEY,
} from '../../services/auth.service';
import { ThesisDetail } from './thesis-detail';

const seedAdminSession = (): void => {
  const expiration = Math.floor(Date.now() / 1000) + 3600;
  const payload = btoa(JSON.stringify({ exp: expiration }));
  localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, `${payload}.test-signature`);
  localStorage.setItem(
    AUTH_USER_STORAGE_KEY,
    JSON.stringify({
      id: '65f1d1f1f1f1f1f1f1f1f1f1f',
      name: 'Library Administrator',
      email: 'admin@ubaguio.edu',
      role: 'admin',
    })
  );
};

const sampleThesis: Thesis = {
  _id: '65f1d1f1f1f1f1f1f1f1f1f1',
  title: 'Computer Vision Foliage Pathology',
  abstract: 'Convolutional neural networks trained on brassica foliage imagery.',
  authors: ['Jezreel Onos'],
  adviser: 'Dr. A. Carino',
  year: 2025,
  category: 'Artificial Intelligence',
  status: 'Archived',
  defenseDate: '2025-04-18T00:00:00.000Z',
};

const findNeedsReviewBadge = (host: HTMLElement): HTMLElement | undefined =>
  Array.from(host.querySelectorAll<HTMLElement>('.badge')).find(
    (badge) => badge.textContent?.trim() === 'Needs review'
  );

const renderDetail = (thesis: Thesis): HTMLElement => {
  TestBed.configureTestingModule({
    imports: [ThesisDetail],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            paramMap: convertToParamMap({ id: thesis._id as string }),
          },
        },
      },
    ],
  });

  const fixture = TestBed.createComponent(ThesisDetail);
  const http = TestBed.inject(HttpTestingController);

  fixture.detectChanges();
  http.expectOne(`http://localhost:3000/api/theses/${thesis._id}`).flush(thesis);
  fixture.detectChanges();
  http.verify();

  return fixture.nativeElement as HTMLElement;
};

const startDelete = () => {
  TestBed.configureTestingModule({
    imports: [ThesisDetail],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            paramMap: convertToParamMap({ id: sampleThesis._id as string }),
          },
        },
      },
    ],
  });

  const fixture = TestBed.createComponent(ThesisDetail);
  const http = TestBed.inject(HttpTestingController);
  const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

  fixture.detectChanges();
  http.expectOne(`http://localhost:3000/api/theses/${sampleThesis._id}`).flush(sampleThesis);
  fixture.detectChanges();

  const host = fixture.nativeElement as HTMLElement;
  host.querySelector<HTMLButtonElement>('.action-stack .btn--danger')?.click();
  fixture.detectChanges();
  host.querySelectorAll<HTMLButtonElement>('.dialog__button')[1].click();
  fixture.detectChanges();

  const deleteRequest = http.expectOne(`http://localhost:3000/api/theses/${sampleThesis._id}`);

  return { fixture, http, navigateSpy, deleteRequest };
};

describe('ThesisDetail', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    sessionStorage.clear();
    seedAdminSession();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('loads the record, generates citations, and deletes only after confirmation', () => {
    TestBed.configureTestingModule({
      imports: [ThesisDetail],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: sampleThesis._id as string }),
            },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(ThesisDetail);
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.detectChanges();

    const getRequest = http.expectOne(
      `http://localhost:3000/api/theses/${sampleThesis._id}`
    );
    getRequest.flush(sampleThesis);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.detail__title')?.textContent).toContain(sampleThesis.title);
    expect(host.querySelectorAll('.citation__text').length).toBe(2);

    const deleteButton = host.querySelector<HTMLButtonElement>('.action-stack .btn--danger');
    expect(deleteButton).not.toBeNull();
    deleteButton?.click();
    fixture.detectChanges();

    http.expectNone(`http://localhost:3000/api/theses/${sampleThesis._id}`);
    expect(host.querySelector('.dialog')).not.toBeNull();

    const dialogButtons = host.querySelectorAll<HTMLButtonElement>('.dialog__button');
    dialogButtons[1].click();
    fixture.detectChanges();

    const deleteRequest = http.expectOne(
      `http://localhost:3000/api/theses/${sampleThesis._id}`
    );
    expect(deleteRequest.request.method).toBe('DELETE');
    deleteRequest.flush({ message: 'Thesis deleted' }, { status: 200, statusText: 'OK' });
    fixture.detectChanges();

    expect(navigateSpy).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(navigateSpy).toHaveBeenCalledWith(['/theses']);

    http.verify();
  });

  it('shows the needs review badge for a thesis under review', () => {
    const host = renderDetail({ ...sampleThesis, status: 'Under Review' });

    expect(findNeedsReviewBadge(host)).toBeDefined();
  });

  it('hides the needs review badge for statuses other than under review', () => {
    const host = renderDetail(sampleThesis);

    expect(sampleThesis.status).toBe('Archived');
    expect(findNeedsReviewBadge(host)).toBeUndefined();
  });

  it('renders the department and keyword chips when provided', () => {
    const host = renderDetail({
      ...sampleThesis,
      department: 'School of Information Technology',
      keywords: ['computer vision', 'convolutional neural networks'],
    });

    expect(host.textContent).toContain('School of Information Technology');

    const chips = Array.from(host.querySelectorAll<HTMLElement>('.keyword-chip')).map((chip) =>
      chip.textContent?.trim()
    );

    expect(chips).toEqual(['computer vision', 'convolutional neural networks']);
  });

  it('omits the department and keyword chips for records without them', () => {
    const host = renderDetail(sampleThesis);

    expect(host.textContent).not.toContain('Department');
    expect(host.querySelectorAll('.keyword-chip').length).toBe(0);
  });

  it('cancels the redirect when the page is left before the timer fires', () => {
    const { fixture, http, navigateSpy, deleteRequest } = startDelete();

    deleteRequest.flush({ message: 'Thesis deleted' }, { status: 200, statusText: 'OK' });
    fixture.detectChanges();
    fixture.destroy();
    vi.runAllTimers();

    expect(navigateSpy).not.toHaveBeenCalled();
    http.verify();
  });

  it('does not redirect when the page is left while the delete is in flight', () => {
    const { fixture, http, navigateSpy, deleteRequest } = startDelete();

    fixture.destroy();
    deleteRequest.flush({ message: 'Thesis deleted' }, { status: 200, statusText: 'OK' });
    vi.runAllTimers();

    expect(navigateSpy).not.toHaveBeenCalled();
    http.verify();
  });
});
