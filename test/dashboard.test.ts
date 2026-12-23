import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

class Element {
  textContent = '';
  href = '';
  children: (Element | string)[] = [];

  append(...children: (Element | string)[]) { this.children.push(...children); }
  appendChild(child: Element) { this.append(child); }
  replaceChildren(...children: Element[]) { this.children = children; }
}

const source = readFileSync(join(__dirname, '../outreach-hub/js/dashboard.js'), 'utf8');

async function load(data: Record<string, unknown>, failed: string[] = []) {
  const elements: Record<string, Element> = {
    'event-count': new Element(),
    'next-events': new Element(),
    'champion-count': new Element(),
    'objective-count': new Element()
  };
  const errors = jest.fn();
  await runInNewContext(`${source}\nPromise.all([loadEvents(), loadCount('/champions', 'champion-count'), loadCount('/objectives', 'objective-count')]);`, {
    Date,
    console: { error: errors },
    window: { OUTREACH_API_URL: '/events', OUTREACH_CHAMPIONS_API_URL: '/champions', GET_OBJECTIVES_API_URL: '/objectives' },
    fetch: async (url: string) => ({
      ok: !failed.includes(url),
      status: 500,
      json: async () => data[url]
    }),
    document: {
      getElementById: (id: string) => elements[id],
      createElement: () => new Element()
    }
  });
  return { elements, errors };
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 9, 16, 23, 59));
});

afterEach(() => jest.useRealTimers());

test('shows counts and upcoming events in date order', async () => {
  const { elements } = await load({
    '/events': [
      { id: 'later', Name: 'Later', Date: '2026-10-20', Location: 'London' },
      { id: 'past', Name: 'Past', Date: '2026-10-15' },
      { id: 'today /', Name: 'Today', Date: '2026-10-16' }
    ],
    '/champions': [{}, {}],
    '/objectives': [{}]
  });
  expect(elements['event-count'].textContent).toBe('2');
  expect(elements['champion-count'].textContent).toBe('2');
  expect(elements['objective-count'].textContent).toBe('1');
  const list = elements['next-events'].children[0] as Element;
  const first = list.children[0] as Element;
  expect((first.children[0] as Element).textContent).toBe('Today');
  expect((first.children[0] as Element).href).toBe('event.html?id=today%20%2F');
  expect(((list.children[1] as Element).children[0] as Element).textContent).toBe('Later');
});

test('shows an empty state and keeps other counts available when a request fails', async () => {
  const { elements, errors } = await load({ '/events': [], '/objectives': [] }, ['/champions']);
  expect(elements['event-count'].textContent).toBe('0');
  expect(elements['next-events'].textContent).toBe('No upcoming events.');
  expect(elements['champion-count'].textContent).toBe('Unable to load.');
  expect(elements['objective-count'].textContent).toBe('0');
  expect(errors).toHaveBeenCalled();
});

test('reports invalid event dates instead of displaying a misleading count', async () => {
  const { elements } = await load({
    '/events': [{ id: 'bad', Date: '2026-02-30' }],
    '/champions': [],
    '/objectives': []
  });
  expect(elements['event-count'].textContent).toBe('Unable to load.');
  expect(elements['next-events'].textContent).toBe('Unable to load upcoming events.');
});
