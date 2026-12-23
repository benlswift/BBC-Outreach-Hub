async function fetchList(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  const data = await response.json();
  if (!Array.isArray(data)) {
    throw new Error('Expected an array.');
  }
  return data;
}

async function loadCount(url, elementId) {
  const element = document.getElementById(elementId);
  try {
    const items = await fetchList(url);
    element.textContent = String(items.length);
  } catch (error) {
    console.error(error);
    element.textContent = 'Unable to load.';
  }
}

async function countThisYear(url, elementId){
  const element = document.getElementById(elementId);
  try {
    const items = await fetchList(url);
    const thisYear = new Date().getFullYear();
    const count = items.filter(item => {
      const date = new Date(item.Date);
      return date.getFullYear() === thisYear;
    }).length;
    element.textContent = String(count);
  } catch (error) {
    console.error(error);
    element.textContent = 'Unable to load.';
  }
}

function isValidEventDate(date) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date;
}

async function championsEngaged(url, elementId) {
  const element = document.getElementById(elementId);
  try {
    const events = await fetchList(url);
    const today = new Date();
    const year = today.getFullYear();
    const todayDate = `${year}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const championIds = new Set();
    for (const event of events) {
      if (!isValidEventDate(event.Date)) {
        throw new Error(`Invalid date for outreach event: ${event.id}`);
      }
      if (event.Date >= `${year}-01-01` && event.Date <= todayDate) {
        if (event.People != null && (!Array.isArray(event.People) ||
            event.People.some(id => typeof id !== 'string' || !id.trim()))) {
          throw new Error(`Invalid people for outreach event: ${event.id}`);
        }
        for (const id of event.People ?? []) {
          championIds.add(id);
        }
      }
    }
    element.textContent = String(championIds.size);
  } catch (error) {
    console.error(error);
    element.textContent = 'Unable to load.';
  }
}

async function objectivesAchieved(url, elementId) {
// count++ if an OKR has all green key results

// get key result
// for each objective ID
// if all item.Progress >= 75, add to count

  const results = await fetchList(url);
  const objectiveIds = new Set(results.map(result => result.ObjectiveID));
  const element = document.getElementById(elementId);
  const count = [...objectiveIds].filter(id => {
    const matchingResults = results.filter(result => result.ObjectiveID === id);
    return matchingResults.every(result => result.Progress >= 75);
  }).length;

  element.textContent = String(count);

}

async function loadEvents() {
  const count = document.getElementById('event-count');
  const container = document.getElementById('next-events');
  try {
    const events = await fetchList(window.OUTREACH_API_URL);
    const today = new Date();
    const todayDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    for (const event of events) {
      if (!isValidEventDate(event.Date)) {
        throw new Error(`Invalid date for outreach event: ${event.id}`);
      }
    }
    const upcoming = events.filter(event => event.Date >= todayDate)
      .sort((a, b) => a.Date.localeCompare(b.Date));
    count.textContent = String(upcoming.length);

    if (!upcoming.length) {
      container.textContent = 'No upcoming events.';
      return;
    }
    const list = document.createElement('ul');
    for (const event of upcoming.slice(0, 3)) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = `event.html?id=${encodeURIComponent(event.id)}`;
      link.textContent = event.Name ?? 'Untitled event';
      item.append(link, ` - ${event.Date}${event.Location ? `, ${event.Location}` : ''}`);
      list.appendChild(item);
    }
    container.replaceChildren(list);
  } catch (error) {
    console.error(error);
    count.textContent = 'Unable to load.';
    container.textContent = 'Unable to load upcoming events.';
  }
}

loadEvents();
loadCount(window.OUTREACH_CHAMPIONS_API_URL, 'champion-count');
loadCount(window.GET_OBJECTIVES_API_URL, 'objective-count');
countThisYear(window.OUTREACH_API_URL, 'event-count-year');
championsEngaged(window.OUTREACH_API_URL, 'champion-count-year');
objectivesAchieved(window.GET_KEY_RESULTS_API_URL, 'objective-count-year');

