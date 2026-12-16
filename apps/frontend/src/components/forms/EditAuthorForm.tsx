'use client';
import React, { useEffect, useState } from 'react';

import { api, apiErrorMessage } from '@/lib/api';
import { RequestError } from '@/components/ui/RequestError';
import type { Author } from '@/types/ContentItems';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button, Card, Input } from '@forma/ui';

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

  const setField = (name: 'firstName' | 'lastName') => (text: string) =>
    setContentItem((current) => ({ ...current, [name]: text }));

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
    <div className="mx-auto max-w-md px-4 py-8">
      <h3 className="mb-6 font-heading text-2xl text-forma-text">
        {id ? 'Update' : 'Create'} &quot;{entity}&quot; content item |{' '}
        <Link
          href={`/${entity}`}
          className="text-forma-accent-text underline underline-offset-4"
        >
          Back to {entity} list
        </Link>
      </h3>
      {error && <RequestError message={error} />}
      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="First Name:"
            name="firstName"
            value={contentItem.firstName}
            onChangeText={setField('firstName')}
          />
          <Input
            label="Last Name:"
            name="lastName"
            value={contentItem.lastName}
            onChangeText={setField('lastName')}
          />
          <Button type="submit" className="w-full">
            Submit
          </Button>
        </form>
      </Card>
    </div>
  );
};

export default EditAuthorForm;
