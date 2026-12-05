// User profiles (in-memory store).
const users = new Map();

export function seedUsers() {
  users.clear();
  users.set('u-1', { id: 'u-1', name: 'Ada', avatarKey: null });
  users.set('u-2', { id: 'u-2', name: 'Grace', avatarKey: null });
}

export function findUser(id) {
  return users.get(id) ?? null;
}

export function updateUser(id, changes) {
  const user = users.get(id);
  if (!user) return null;
  const updated = { ...user, ...changes };
  users.set(id, updated);
  return updated;
}

seedUsers();
