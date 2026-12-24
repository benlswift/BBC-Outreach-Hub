import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

class Element {
  textContent = '';
  value = '';
  href = '';
  children: (Element | string)[] = [];
  private listeners: Record<string, () => void> = {};

  append(...children: (Element | string)[]) { this.children.push(...children); }
  appendChild(child: Element) { this.append(child); }
  replaceChildren(...children: Element[]) { this.children = children; }
  addEventListener(type: string, listener: () => void) { this.listeners[type] = listener; }
  click() { this.listeners.click?.(); }
}

const source = readFileSync(join(__dirname, '../outreach-hub/js/dashboard.js'), 'utf8');
const instrumentedSource = source.replace(
  /^(loadEvents|loadCount|countThisYear|championsEngaged|objectivesAchieved)\((.*)\);$/gm,
  'pending.push($1($2));'
);

async function load(data: Record<string, unknown>, failed: string[] = []) {
  const elements: Record<string, Element> = {
    'event-count': new Element(),
    'next-events': new Element(),
    'champion-count': new Element(),
    'objective-count': new Element(),
    'event-start-date': new Element(),
    'event-end-date': new Element(),
    'apply-date-range': new Element(),
    'event-count-year': new Element(),
    'champion-count-year': new Element(),
    'objective-count-year': new Element()
  };
  const errors = jest.fn();
  const alert = jest.fn();
  const fetch = jest.fn(async (url: string) => ({
    ok: !failed.includes(url),
    status: 500,
    json: async () => url in data ? data[url] : []
  }));
  await runInNewContext(`const pending = [];\n${instrumentedSource}\nPromise.allSettled(pending);`, {
    Date,
    alert,
    console: { error: errors },
    window: {
      OUTREACH_API_URL: '/events',
      OUTREACH_CHAMPIONS_API_URL: '/champions',
      GET_OBJECTIVES_API_URL: '/objectives',
      GET_KEY_RESULTS_API_URL: '/key-results'
    },
    fetch,
    document: {
      getElementById: (id: string) => elements[id],
      createElement: () => new Element()
    }
  });
  return { elements, errors, alert, fetch };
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
  expect(elements['champion-count-year'].textContent).toBe('Unable to load.');
});

test('counts events and distinct champions within the past year, including today', async () => {
  const { elements } = await load({
    '/events': [
      { Date: '2026-01-02', People: ['a', 'b', 'c'] },
      { Date: '2026-10-16', People: ['a', 'd'] },
      { Date: '2026-04-01' },
      { Date: '2025-12-30', People: ['old'] },
      { Date: '2025-10-16', People: ['start'] },
      { Date: '2025-10-15', People: ['too-old'] },
      { Date: '2026-10-17', People: ['future'] }
    ]
  });
  expect(elements['champion-count-year'].textContent).toBe('6');
  expect(elements['event-count-year'].textContent).toBe('5');
});

test('initializes the date range from one year ago through today', async () => {
  const { elements } = await load({});
  expect(elements['event-start-date'].value).toBe('2025-10-16');
  expect(elements['event-end-date'].value).toBe('2026-10-16');
});

test('uses February 28 in the previous year when today is leap day', async () => {
  jest.setSystemTime(new Date(2028, 1, 29, 12));
  const { elements } = await load({});
  expect(elements['event-start-date'].value).toBe('2027-02-28');
  expect(elements['event-end-date'].value).toBe('2028-02-29');
});

test('applies the selected date range to event and champion counts', async () => {
  const { elements } = await load({
    '/events': [
      { Date: '2026-01-02', People: ['a'] },
      { Date: '2026-04-01', People: ['b', 'c'] }
    ]
  });
  elements['event-start-date'].value = '2026-04-01';
  elements['event-end-date'].value = '2026-04-30';
  elements['apply-date-range'].click();
  await jest.advanceTimersByTimeAsync(0);
  expect(elements['event-count-year'].textContent).toBe('1');
  expect(elements['champion-count-year'].textContent).toBe('2');
});

test('does not reload counts for an invalid date range', async () => {
  const { elements, alert, fetch } = await load({});
  fetch.mockClear();
  elements['event-start-date'].value = '2026-05-01';
  elements['event-end-date'].value = '2026-04-01';
  elements['apply-date-range'].click();
  expect(alert).toHaveBeenCalledWith('Choose a valid date range.');
  expect(fetch).not.toHaveBeenCalled();
});

test.each([
  { Date: '2026-02-30', People: ['a'] },
  { Date: '2026-04-01', People: 'a' },
  { Date: '2026-04-01', People: [''] }
])('reports invalid data in the champions engaged count', async event => {
  const { elements, errors } = await load({ '/events': [event] });
  expect(elements['champion-count-year'].textContent).toBe('Unable to load.');
  expect(errors).toHaveBeenCalled();
});

test('counts objectives only when all their key results have at least 75% progress', async () => {
  const { elements } = await load({
    '/key-results': [
      { ObjectiveID: 'a', Progress: 75 },
      { ObjectiveID: 'a', Progress: 100 },
      { ObjectiveID: 'b', Progress: 100 },
      { ObjectiveID: 'b', Progress: 74 },
      { ObjectiveID: 'c', Progress: 80 }
    ]
  });
  expect(elements['objective-count-year'].textContent).toBe('2');
});

test('shows zero when there are no events or key results', async () => {
  const { elements } = await load({});
  expect(elements['event-count-year'].textContent).toBe('0');
  expect(elements['champion-count-year'].textContent).toBe('0');
  expect(elements['objective-count-year'].textContent).toBe('0');
});

test('shows an error when key results cannot be loaded', async () => {
  const { elements, errors } = await load({}, ['/key-results']);
  expect(elements['objective-count-year'].textContent).toBe('Unable to load.');
  expect(errors).toHaveBeenCalled();
});
