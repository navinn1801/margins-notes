<script setup>
import { computed, nextTick, onMounted, ref } from 'vue';
import { ArrowDownWideNarrow, FileText, LayoutGrid, List, Plus, Search, Trash2, X } from 'lucide-vue-next';
import { request, saveNote } from './api';

const notes = ref([]);
const loading = ref(true);
const loadError = ref('');
const actionError = ref('');
const query = ref('');
const sort = ref('updated');
const view = ref('grid');
const announcement = ref('');
const busy = ref(false);
const mode = ref('');
const editing = ref(null);
const title = ref('');
const content = ref('');
const dialog = ref(null);
const titleInput = ref(null);
const cancelButton = ref(null);
const addButton = ref(null);
let opener;

const visibleNotes = computed(() => {
  const term = query.value.trim().toLowerCase();
  const matches = notes.value.filter(note => [note.title, note.content].some(value => value.toLowerCase().includes(term)));
  if (sort.value === 'title') return matches.sort((a, b) => a.title.localeCompare(b.title));
  if (sort.value === 'oldest') return matches.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
  return matches.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id);
});

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const noteCount = computed(() => {
  const total = notes.value.length;
  const label = total === 1 ? 'note' : 'notes';
  return query.value.trim() ? `${visibleNotes.value.length} of ${total} ${label}` : `${total} ${label}`;
});
const tones = ['sage', 'lilac', 'sand', 'rose'];

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    notes.value = await request();
  } catch (error) {
    loadError.value = error.message || 'Could not load notes.';
  } finally {
    loading.value = false;
  }
}

async function openEditor(note, event) {
  if (loading.value || loadError.value) return;
  opener = event?.currentTarget;
  editing.value = note;
  title.value = note?.title ?? '';
  content.value = note?.content ?? '';
  actionError.value = '';
  mode.value = 'editor';
  await nextTick();
  dialog.value.showModal();
  titleInput.value.focus();
}

async function confirmDelete() {
  actionError.value = '';
  mode.value = 'delete';
  await nextTick();
  cancelButton.value.focus();
}

async function openEditorAgain() {
  actionError.value = '';
  mode.value = 'editor';
  await nextTick();
  titleInput.value.focus();
}

function closeDialog() {
  if (!busy.value) dialog.value.close();
}

async function restoreFocus() {
  mode.value = '';
  await nextTick();
  (opener?.isConnected ? opener : addButton.value)?.focus();
}

async function submit() {
  if (busy.value) return;
  busy.value = true;
  actionError.value = '';
  try {
    const note = await saveNote(editing.value?.id, { title: title.value, content: content.value });
    notes.value = [note, ...notes.value.filter(current => current.id !== note.id)];
    if (!editing.value) query.value = '';
    announcement.value = editing.value ? 'Note updated.' : 'Note created.';
    dialog.value.close();
  } catch (error) {
    actionError.value = error.message;
  } finally {
    busy.value = false;
  }
}

async function deleteNote() {
  if (busy.value) return;
  busy.value = true;
  actionError.value = '';
  try {
    await request(`/${editing.value.id}`, { method: 'DELETE' });
    notes.value = notes.value.filter(note => note.id !== editing.value.id);
    announcement.value = 'Note deleted.';
    await nextTick();
    dialog.value.close();
  } catch (error) {
    actionError.value = error.message;
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand"><img src="/mark.svg" width="40" height="40" alt=""> Margins<span>.</span></div>
      <button ref="addButton" class="primary" :disabled="loading || Boolean(loadError)" @click="openEditor(null, $event)">
        <Plus :size="19" aria-hidden="true" /> New note
      </button>
    </div>
  </header>

  <main>
    <section class="intro" aria-labelledby="page-title">
      <div class="intro-copy">
        <h1 id="page-title">All notes<span>.</span></h1>
        <p>A little room for everything on your mind.</p>
      </div>
      <div class="paper-art" aria-hidden="true">
        <div class="paper paper-back"></div>
        <div class="paper paper-front"><i></i><i></i><i></i><i></i></div>
      </div>
    </section>

    <section class="workspace" aria-label="Notes">
      <div class="toolbar">
        <div class="search-box">
          <Search :size="19" aria-hidden="true" />
          <input v-model="query" type="search" aria-label="Search notes" placeholder="Search notes…">
        </div>
        <div class="tools">
          <label class="sort-box">
            <ArrowDownWideNarrow :size="17" aria-hidden="true" />
            <select v-model="sort" aria-label="Sort notes">
              <option value="updated">Last edited</option>
              <option value="oldest">Oldest first</option>
              <option value="title">Title A–Z</option>
            </select>
          </label>
          <div class="toggle" role="group" aria-label="Notes layout">
            <button type="button" aria-label="Grid view" :aria-pressed="view === 'grid'" @click="view = 'grid'"><LayoutGrid :size="17" aria-hidden="true" /></button>
            <button type="button" aria-label="List view" :aria-pressed="view === 'list'" @click="view = 'list'"><List :size="19" aria-hidden="true" /></button>
          </div>
        </div>
      </div>

      <p v-if="loading" class="empty" role="status">Loading notes…</p>
      <div v-else-if="loadError" class="empty">
        <h2>Couldn’t load your notes</h2>
        <p role="alert">{{ loadError }}</p>
        <button class="secondary" @click="load">Try again</button>
      </div>
      <template v-else>
        <p class="count" role="status">{{ noteCount }}</p>
        <div v-if="!visibleNotes.length" class="empty">
          <span class="empty-icon"><FileText :size="26" aria-hidden="true" /></span>
          <h2>{{ query.trim() ? 'No matching notes' : 'Start with a note' }}</h2>
          <p>{{ query.trim() ? 'Try another word or clear your search.' : 'Capture a thought, a plan, or something to remember.' }}</p>
          <button v-if="query.trim()" class="secondary" @click="query = ''">Clear search</button>
          <button v-else class="primary" @click="openEditor(null, $event)"><Plus :size="19" aria-hidden="true" /> New note</button>
        </div>
        <ul v-else class="notes" :class="{ 'as-list': view === 'list' }">
          <li v-for="note in visibleNotes" :key="note.id" :class="tones[(note.id - 1) % tones.length]">
            <button class="note" type="button" :aria-label="`Open note: ${note.title}`" @click="openEditor(note, $event)">
              <span class="note-icon"><FileText :size="18" aria-hidden="true" /></span>
              <span class="note-text">
                <span class="note-title">{{ note.title }}</span>
                <span class="note-content">{{ note.content }}</span>
              </span>
              <time :datetime="note.updatedAt">{{ dateFormat.format(new Date(note.updatedAt)) }}</time>
            </button>
          </li>
        </ul>
      </template>
    </section>
    <p class="sr-only" role="status">{{ announcement }}</p>
  </main>

  <dialog ref="dialog" aria-labelledby="dialog-title" @cancel.prevent="!busy && (mode === 'delete' ? openEditorAgain() : closeDialog())" @close="restoreFocus">
    <div v-if="mode === 'editor'" class="dialog-inner">
      <div class="dialog-header">
        <h2 id="dialog-title">{{ editing ? 'Edit note' : 'New note' }}</h2>
        <button class="icon-button" type="button" aria-label="Close editor" :disabled="busy" @click="closeDialog"><X :size="22" aria-hidden="true" /></button>
      </div>
      <form @submit.prevent="submit">
        <label for="note-title">Title</label>
        <input id="note-title" ref="titleInput" v-model="title" required maxlength="120" placeholder="Give your note a title" :disabled="busy">
        <label for="note-content">Content</label>
        <textarea id="note-content" v-model="content" required maxlength="20000" placeholder="What’s on your mind?" rows="8" :disabled="busy"></textarea>
        <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>
        <div class="dialog-actions">
          <button v-if="editing" type="button" class="delete-link" :disabled="busy" @click="confirmDelete"><Trash2 :size="17" aria-hidden="true" /> Delete</button>
          <button type="button" class="secondary" :disabled="busy" @click="closeDialog">Cancel</button>
          <button class="primary" :disabled="busy">{{ busy ? 'Saving…' : 'Save note' }}</button>
        </div>
      </form>
    </div>
    <div v-else-if="mode === 'delete'" class="dialog-inner">
      <h2 id="dialog-title">Delete note?</h2>
      <p class="delete-copy">“{{ editing.title }}” will be permanently deleted.</p>
      <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>
      <div class="dialog-actions">
        <button ref="cancelButton" class="secondary" :disabled="busy" @click="openEditorAgain">Cancel</button>
        <button class="danger" :disabled="busy" @click="deleteNote">{{ busy ? 'Deleting…' : 'Delete note' }}</button>
      </div>
    </div>
  </dialog>
</template>
