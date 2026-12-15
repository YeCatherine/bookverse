'use client';
import React, { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Author as AuthorItem } from '@/types/ContentItems';

const Author = ({ params }: { params: { id: string } }) => {
  const [contentItem, setContentItem] = useState<AuthorItem | null>(null);
  const entity = 'author';
  useEffect(() => {
    const fetchAuthor = async () => {
      const result = await api.get<AuthorItem>(`/${entity}/${params.id}`);
      setContentItem(result.data);
    };

    fetchAuthor();
  }, [params.id]);

  return (
    <div>
      <h1>Author</h1>
      <h2>First Name : {contentItem?.firstName}</h2>
      <h2>Last Name : {contentItem?.lastName}</h2>
      {contentItem?.createdAt}
      {contentItem?.updatedAt}
    </div>
  );
};

export default Author;
