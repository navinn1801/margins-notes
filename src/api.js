export async function request(path = '', options) {
  const response = await fetch(`/api/notes${path}`, options);
  if (response.status === 204) return;
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? 'The request could not be completed.');
  return body;
}

export function saveNote(id, note) {
  return request(id ? `/${id}` : '', {
    method: id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(note),
  });
}
