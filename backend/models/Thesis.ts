/**
 * Author: Jezreel M. Onos
 * Date: November 15, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

import { Schema, model, Document } from 'mongoose';

export type ThesisCategory =
  | 'Artificial Intelligence'
  | 'Data Science'
  | 'Software Engineering'
  | 'Network & Security'
  | 'Web & Mobile Development';

export type ThesisStatus = 'Under Review' | 'Approved' | 'Published' | 'Archived';

export const THESIS_CATEGORIES: ThesisCategory[] = [
  'Artificial Intelligence',
  'Data Science',
  'Software Engineering',
  'Network & Security',
  'Web & Mobile Development',
];

export const THESIS_STATUSES: ThesisStatus[] = [
  'Under Review',
  'Approved',
  'Published',
  'Archived',
];

const normalizeWhitespace = (value: unknown): string =>
  String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

export const buildDuplicateKey = (source: {
  title?: unknown;
  authors?: unknown;
  year?: unknown;
}): string => {
  const title = normalizeWhitespace(source.title);
  const authors = Array.isArray(source.authors)
    ? source.authors
        .map((author) => normalizeWhitespace(author))
        .filter((author) => author.length > 0)
        .sort()
        .join('|')
    : '';
  const year = Number(source.year);

  return `${title}::${authors}::${year}`;
};

export interface IThesis extends Document {
  title: string;
  abstract: string;
  authors: string[];
  adviser: string;
  year: number;
  department?: string;
  keywords: string[];
  category: ThesisCategory;
  status: ThesisStatus;
  defenseDate: Date;
  duplicateKey?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const thesisSchema = new Schema<IThesis>(
  {
    title: {
      type: String,
      required: [true, 'Thesis title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    abstract: {
      type: String,
      required: [true, 'Abstract is required'],
      trim: true,
    },
    authors: {
      type: [String],
      required: [true, 'At least one author is required'],
      validate: {
        validator: (v: string[]) => Array.isArray(v) && v.length > 0,
        message: 'Must include at least one author',
      },
    },
    adviser: {
      type: String,
      required: [true, 'Adviser name is required'],
      trim: true,
    },
    year: {
      type: Number,
      required: [true, 'Publication year is required'],
      min: [2000, 'Year must be 2000 or later'],
      max: [new Date().getFullYear() + 1, 'Year cannot be in the future'],
    },
    department: {
      type: String,
      trim: true,
      maxlength: [120, 'Department must not exceed 120 characters.'],
      default: '',
    },
    keywords: {
      type: [String],
      default: [],
      validate: [
        {
          validator: (value: string[]) => Array.isArray(value) && value.length <= 15,
          message: 'A maximum of 15 keywords is allowed.',
        },
        {
          validator: (value: string[]) =>
            Array.isArray(value) &&
            value.every((keyword) => String(keyword).trim().length <= 40),
          message: 'Each keyword must not exceed 40 characters.',
        },
      ],
    },
    duplicateKey: {
      type: String,
      unique: true,
      sparse: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: {
        values: THESIS_CATEGORIES,
        message: '{VALUE} is not an accepted category',
      },
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: THESIS_STATUSES,
        message: '{VALUE} is not an accepted status',
      },
      default: 'Under Review',
    },
    defenseDate: {
      type: Date,
      required: [true, 'Defense date is required'],
    },
  },
  {
    timestamps: true,
  }
);

thesisSchema.pre('validate', function () {
  this.duplicateKey = buildDuplicateKey(this);
});

export const Thesis = model<IThesis>('Thesis', thesisSchema);
