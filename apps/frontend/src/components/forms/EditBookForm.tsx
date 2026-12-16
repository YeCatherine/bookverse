import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, apiErrorMessage } from '@/lib/api';
import { accountApi } from '@/lib/account';
import { EditorsOnly } from '@/components/account/EditorsOnly';
import { RequestError } from '@/components/ui/RequestError';
import type { Author, Book } from '@/types/ContentItems';
import { EditFormEntityHeader } from '@/components/ui/EditFormEntityHeader';
import { Button, Card, Input, Select } from '@forma/ui';

/** Form fields are kept as strings, exactly as the inputs hold them. */
type BookFormValues = {
  title: string;
  authorId: string;
  pageCount: string;
  releaseDate: string;
};

type AuthorPage = { data: Author[]; totalPages: number };

const emptyForm: BookFormValues = {
  title: '',
  authorId: '',
  pageCount: '',
  releaseDate: '',
};

/** Loads every author page so the select is not cut off at one page. */
async function fetchAllAuthors(): Promise<Author[]> {
  const authors: Author[] = [];
  for (let page = 1; ; page++) {
    const { data } = await api.get<AuthorPage>(
      `/author?page=${page}&limit=100`,
    );
    authors.push(...data.data);
    if (page >= data.totalPages) {
      return authors;
    }
  }
}

function toFormValues(book: Book): BookFormValues {
  return {
    title: book.title ?? '',
    authorId: book.author ? String(book.author.id) : '',
    pageCount: book.pageCount != null ? String(book.pageCount) : '',
    // The API returns an ISO timestamp; <input type="date"> needs YYYY-MM-DD.
    releaseDate: book.releaseDate ? book.releaseDate.slice(0, 10) : '',
  };
}

const EditBookForm = ({ entity = 'book' }: { entity: string }) => {
  // Absent on the create page.
  const { id } = useParams<{ id?: string }>();
  const [contentItem, setContentItem] = useState<BookFormValues>(emptyForm);
  const [optionsList, setOptionsList] = useState<Author[]>([]);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAllAuthors()
      .then(setOptionsList)
      .catch((err) => setError(apiErrorMessage(err)));
  }, []);

  useEffect(() => {
    const fetchBook = async () => {
      const result = await api.get<Book>(`/${entity}/${id}`);
      setContentItem(toFormValues(result.data));
    };

    if (id) {
      fetchBook().catch((err) => setError(apiErrorMessage(err)));
    }
  }, [entity, id]);

  const setField = (name: keyof BookFormValues) => (text: string) =>
    setContentItem((current) => ({ ...current, [name]: text }));
  const authorOptions = [
    { value: '', label: 'Select an author', disabled: true },
    ...optionsList.map((option) => ({
      value: String(option.id),
      label: `${option.firstName} ${option.lastName}`,
    })),
  ];

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const payload = {
      title: contentItem.title,
      authorId: Number(contentItem.authorId),
      pageCount: Number(contentItem.pageCount),
      releaseDate: contentItem.releaseDate,
    };
    setError(null);
    try {
      if (id) {
        await accountApi.patch(`/${entity}/${id}`, payload);
      } else {
        await accountApi.post(`/${entity}`, payload);
      }
      router.push(`/${entity}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };
  const previewAuthor = optionsList.find(
    (option) => String(option.id) === contentItem.authorId,
  );
  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <EditFormEntityHeader entity={entity} id={id} />
      {error && <RequestError message={error} />}
      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Title:"
            name="title"
            required
            value={contentItem.title}
            onChangeText={setField('title')}
          />
          <Select
            label="Author:"
            name="authorId"
            required
            options={authorOptions}
            value={contentItem.authorId}
            onValueChange={setField('authorId')}
          />
          <Input
            label="Page Count:"
            type="number"
            name="pageCount"
            required
            min={1}
            step={1}
            value={contentItem.pageCount}
            onChangeText={setField('pageCount')}
          />
          {/* Forma 0.1.1 Input has no "date" type; this mirrors its field
              markup so the date picker gets the same tokens and focus ring. */}
          <div className="forma-field">
            <label className="forma-field-label" htmlFor="book-release-date">
              Release Date:
            </label>
            <input
              id="book-release-date"
              type="date"
              name="releaseDate"
              required
              value={contentItem.releaseDate}
              onChange={(e) => setField('releaseDate')(e.target.value)}
              className="forma-input forma-focusable"
            />
          </div>
          <Button type="submit" className="w-full">
            Submit
          </Button>
        </form>
      </Card>
      <section aria-labelledby="book-preview-heading" className="mt-6">
        <h2
          id="book-preview-heading"
          className="font-heading text-xl text-forma-text"
        >
          Draft preview
        </h2>
        <p className="text-sm text-forma-muted">
          How the book will appear in the catalog once saved.
        </p>
        <Card className="mt-2" data-testid="book-preview">
          <p className="font-heading text-2xl text-forma-text">
            {contentItem.title.trim() || 'Untitled'}
          </p>
          <p className="text-forma-muted">
            {previewAuthor
              ? `by ${previewAuthor.firstName} ${previewAuthor.lastName}`
              : 'No author chosen yet'}
          </p>
          <p className="text-forma-muted">
            {[
              contentItem.releaseDate &&
                `Released ${contentItem.releaseDate.slice(0, 4)}`,
              contentItem.pageCount && `${contentItem.pageCount} pages`,
            ]
              .filter(Boolean)
              .join(' · ') || 'Release date and length not set'}
          </p>
        </Card>
      </section>
    </div>
  );
};

/** The form, for editors only (see EditorsOnly). */
const EditBookFormForEditors = (
  props: React.ComponentProps<typeof EditBookForm>,
) => (
  <EditorsOnly>
    <EditBookForm {...props} />
  </EditorsOnly>
);
export default EditBookFormForEditors;
