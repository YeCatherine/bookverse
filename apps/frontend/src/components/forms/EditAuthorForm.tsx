'use client';
import React, { useEffect, useState } from 'react';

import { api, apiErrorMessage } from '@/lib/api';
import { RequestError } from '@/components/ui/RequestError';
import type { Author } from '@/types/ContentItems';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

const EditAuthorForm = ({ entity = 'author' }: { entity: string }) => {
  // Absent on the create page.
  const { id } = useParams<{ id?: string }>();
  const [contentItem, setContentItem] = useState({
    firstName: '',
    lastName: '',
  });
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchAuthor = async () => {
      const result = await api.get<Author>(`/${entity}/${id}`);
      setContentItem({
        firstName: result.data.firstName,
        lastName: result.data.lastName,
      });
    };
    if (id) {
      fetchAuthor().catch((err) => setError(apiErrorMessage(err)));
    }
  }, [entity, id]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setContentItem({ ...contentItem, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    try {
      if (id) {
        await api.patch(`/${entity}/${id}`, contentItem);
      } else {
        await api.post(`/${entity}`, contentItem);
      }
      router.push(`/${entity}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-md mx-auto p-6 bg-white shadow-md rounded-lg">
      <h3 className="text-lg font-semibold mb-4">
        {id ? 'Update' : 'Create'} &quot;{entity}&quot; content item |{' '}
        <Link href={`/${entity}`}>Back to {entity} list</Link>
      </h3>
      {error && <RequestError message={error} />}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">
            First Name:
            <input
              type="text"
              name="firstName"
              value={contentItem.firstName ? contentItem.firstName : ''}
              onChange={handleChange}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-1"
            />
          </label>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Last Name:
            <input
              type="text"
              name="lastName"
              value={contentItem.lastName ? contentItem.lastName : ''}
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

export default EditAuthorForm;
