'use client';
import React, { useEffect, useState } from 'react';

import { api, apiErrorMessage } from '@/lib/api';
import { accountApi } from '@/lib/account';
import { EditorsOnly } from '@/components/account/EditorsOnly';
import { RequestError } from '@/components/ui/RequestError';
import type { Author } from '@/types/ContentItems';
import { useParams, useRouter } from 'next/navigation';
import { EditFormEntityHeader } from '@/components/ui/EditFormEntityHeader';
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
        await accountApi.patch(`/${entity}/${id}`, contentItem);
      } else {
        await accountApi.post(`/${entity}`, contentItem);
      }
      router.push(`/${entity}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <EditFormEntityHeader entity={entity} id={id} />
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

/** The form, for editors only (see EditorsOnly). */
const EditAuthorFormForEditors = (
  props: React.ComponentProps<typeof EditAuthorForm>,
) => (
  <EditorsOnly>
    <EditAuthorForm {...props} />
  </EditorsOnly>
);
export default EditAuthorFormForEditors;
