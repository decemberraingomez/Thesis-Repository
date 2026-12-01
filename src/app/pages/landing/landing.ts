/**
 * Author: Jezreel M. Onos
 * Co-author: December Rain Gomez
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ThesisService, ThesisStatusSummary } from '../../services/thesis.service';

@Component({
  selector: 'app-landing',
  imports: [FormsModule],
  styleUrl: './landing.css',
  templateUrl: './landing.html',
})
export class Landing implements OnInit {
  private readonly router = inject(Router);
  private readonly thesisService = inject(ThesisService);

  protected readonly query = signal('');
  protected readonly summary = signal<ThesisStatusSummary | null>(null);
  protected readonly summaryError = signal('');

  ngOnInit(): void {
    this.thesisService.getStatusSummary().subscribe({
      next: (summary) => this.summary.set(summary),
      error: () => this.summaryError.set('The status summary is unavailable right now.'),
    });
  }

  protected onSearchInput(event: Event): void {
    const target = event.target;

    if (target instanceof HTMLInputElement) {
      this.query.set(target.value);
    }
  }

  protected onSearch(event: Event): void {
    event.preventDefault();
    const term = this.query().trim();

    void this.router.navigate(['/theses'], term ? { queryParams: { q: term } } : {});
  }
}
