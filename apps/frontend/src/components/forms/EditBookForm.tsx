import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, apiErrorMessage } from '@/lib/api';
import { RequestError } from '@/components/ui/RequestError';
import type { Author, Book } from '@/types/ContentItems';
import { EditFormEntityHeader } from '@/components/ui/EditFormEntityHeader';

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

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    setContentItem({ ...contentItem, [e.target.name]: e.target.value });
  };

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
        await api.patch(`/${entity}/${id}`, payload);
      } else {
        await api.post(`/${entity}`, payload);
      }
      router.push(`/${entity}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };
  return (
    <div className="max-w-md mx-auto p-6 bg-white shadow-md rounded-lg">
      <EditFormEntityHeader entity={entity} id={id} />
      {error && <RequestError message={error} />}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Title:
            <input
              type="text"
              name="title"
              required
              value={contentItem.title}
              onChange={handleChange}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-1"
            />
          </label>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Author:
            <select
              name="authorId"
              required
              value={contentItem.authorId}
              onChange={handleChange}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-1"
            >
              <option value="" disabled>
                Select an author
              </option>
              {optionsList.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.firstName} {option.lastName}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Page Count:
            <input
              type="number"
              name="pageCount"
              required
              min={1}
              step={1}
              value={contentItem.pageCount}
              onChange={handleChange}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-1"
            />
          </label>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Release Date:
            <input
              type="date"
              name="releaseDate"
              required
              value={contentItem.releaseDate}
              onChange={handleChange}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-1"
            />
          </label>
        </div>
        <button
          type="submit"
          className="w-full text-white bg-blue-500 hover:bg-blue-700 font-medium rounded-md text-sm px-4 py-2"
        >
          Submit
        </button>
      </form>
    </div>
  );
};
export default EditBookForm;
