import type { ApolloServerPlugin } from '@apollo/server';
import {
  type FieldNode,
  type FragmentDefinitionNode,
  getArgumentValues,
  getNamedType,
  getNullableType,
  GraphQLError,
  type GraphQLNamedType,
  type GraphQLSchema,
  isListType,
  isObjectType,
  isInterfaceType,
  Kind,
  type OperationDefinitionNode,
  type SelectionSetNode,
} from 'graphql';
import { MAX_PAGE_SIZE } from './pagination.args';

/**
 * Nested fields on the longest path, the leaf included:
 * `{ books { totalCount } }` has depth 2. Seven allows a list of authors with
 * a page of each one's books (authors → edges → node → books → edges → node
 * → title) and nothing deeper, so the Book.author ↔ Author.books cycle
 * cannot be followed a second time.
 */
export const MAX_DEPTH = 7;

/**
 * Objects a query may ask for at most, counting every list as full: a page
 * multiplies what is under its edges by its `first`. 100 books with their
 * authors cost 302; 100 authors with 100 books each cost 20,301.
 */
export const MAX_COST = 2000;

export type QueryLimits = { maxDepth: number; maxCost: number };

type Fragments = Record<string, FragmentDefinitionNode>;

/**
 * Refuses a query that is too deep or would fetch too much, after it parsed
 * and validated and before any resolver runs. Variables count: `first: $n`
 * is measured with the value sent.
 */
export function queryLimitsPlugin(
  limits: QueryLimits = { maxDepth: MAX_DEPTH, maxCost: MAX_COST },
): ApolloServerPlugin {
  return {
    async requestDidStart() {
      return {
        async didResolveOperation({ document, operation, schema, request }) {
          const fragments: Fragments = {};
          for (const definition of document.definitions) {
            if (definition.kind === Kind.FRAGMENT_DEFINITION) {
              fragments[definition.name.value] = definition;
            }
          }
          const depth = depthOf(operation.selectionSet, fragments);
          if (depth > limits.maxDepth) {
            throw tooComplex(
              `Query is ${depth} fields deep; the limit is ${limits.maxDepth}`,
            );
          }
          const cost = costOf(
            operation,
            schema,
            fragments,
            request.variables ?? {},
          );
          if (cost > limits.maxCost) {
            throw tooComplex(
              `Query would fetch about ${cost} objects; the limit is ${limits.maxCost}. Ask for smaller pages`,
            );
          }
        },
      };
    },
  };
}

const tooComplex = (message: string) =>
  new GraphQLError(message, {
    extensions: { code: 'QUERY_TOO_COMPLEX', http: { status: 400 } },
  });

/**
 * Fields on the longest path, fragments inlined. Each fragment is measured
 * once: fragments that spread each other twice per level would otherwise
 * double the work with every level.
 */
function depthOf(
  selectionSet: SelectionSetNode,
  fragments: Fragments,
  measured = new Map<string, number>(),
): number {
  let deepest = 0;
  for (const selection of selectionSet.selections) {
    let depth = 0;
    if (selection.kind === Kind.FIELD) {
      if (selection.name.value === '__typename') continue;
      depth =
        1 +
        (selection.selectionSet
          ? depthOf(selection.selectionSet, fragments, measured)
          : 0);
    } else if (selection.kind === Kind.INLINE_FRAGMENT) {
      depth = depthOf(selection.selectionSet, fragments, measured);
    } else {
      const name = selection.name.value;
      const fragment = fragments[name];
      if (!fragment) continue;
      depth =
        measured.get(name) ??
        depthOf(fragment.selectionSet, fragments, measured);
      measured.set(name, depth);
    }
    deepest = Math.max(deepest, depth);
  }
  return deepest;
}

/**
 * Objects the query can return. A field with a `first` argument sets the
 * size of the next list below it (its edges); any other list counts as a
 * full page. Scalars are free. A fragment counts every time it is spread,
 * but is measured once per page size, the only thing about the place it is
 * spread in that changes its cost.
 */
function costOf(
  operation: OperationDefinitionNode,
  schema: GraphQLSchema,
  fragments: Fragments,
  variables: Record<string, unknown>,
): number {
  const root =
    operation.operation === 'mutation'
      ? schema.getMutationType()
      : operation.operation === 'subscription'
        ? schema.getSubscriptionType()
        : schema.getQueryType();
  const measured = new Map<string, number>();
  /** The cost for one parent object; a list multiplies what is below it. */
  const walk = (
    selectionSet: SelectionSetNode,
    parent: GraphQLNamedType | null | undefined,
    pageSize: number | null,
  ): number => {
    let total = 0;
    for (const selection of selectionSet.selections) {
      if (selection.kind === Kind.INLINE_FRAGMENT) {
        const type = selection.typeCondition;
        total += walk(
          selection.selectionSet,
          type ? schema.getType(type.name.value) : parent,
          pageSize,
        );
        continue;
      }
      if (selection.kind === Kind.FRAGMENT_SPREAD) {
        const fragment = fragments[selection.name.value];
        if (!fragment) continue;
        const key = `${selection.name.value}:${pageSize}`;
        const cost =
          measured.get(key) ??
          walk(
            fragment.selectionSet,
            schema.getType(fragment.typeCondition.name.value),
            pageSize,
          );
        measured.set(key, cost);
        total += cost;
        continue;
      }
      if (!selection.selectionSet) continue;
      const definition =
        parent && (isObjectType(parent) || isInterfaceType(parent))
          ? parent.getFields()[selection.name.value]
          : undefined;
      if (!definition) continue;
      const isList = isListType(getNullableType(definition.type));
      const count = isList ? pageSize ?? MAX_PAGE_SIZE : 1;
      const first = pageSizeOf(definition, selection, variables);
      total +=
        count *
        (1 +
          walk(
            selection.selectionSet,
            getNamedType(definition.type),
            isList ? null : first ?? pageSize,
          ));
    }
    return total;
  };
  return walk(operation.selectionSet, root, null);
}

/** The page size a connection field asks for, kept within 1…MAX_PAGE_SIZE. */
function pageSizeOf(
  definition: Parameters<typeof getArgumentValues>[0],
  field: FieldNode,
  variables: Record<string, unknown>,
): number | null {
  if (!definition.args.some((arg) => arg.name === 'first')) return null;
  let first: unknown;
  try {
    first = getArgumentValues(definition, field, variables).first;
  } catch {
    // Bad arguments are reported when the query runs.
    first = undefined;
  }
  return typeof first === 'number' && Number.isFinite(first)
    ? Math.min(Math.max(Math.trunc(first), 1), MAX_PAGE_SIZE)
    : MAX_PAGE_SIZE;
}
