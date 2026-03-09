import { Inbox, Send, FileText, Trash2, Archive, Star, Folder, PenSquare, ChevronDown, Mail } from 'lucide-react';
import clsx from 'clsx';

const FOLDER_ICONS = {
  'Inbox': Inbox,
  'Sent Items': Send,
  'Drafts': FileText,
  'Deleted Items': Trash2,
  'Archive': Archive,
  'Junk Email': Trash2,
};

function getFolderIcon(name) {
  return FOLDER_ICONS[name] || Folder;
}

function getFolderOrder(name) {
  const order = ['Inbox', 'Drafts', 'Sent Items', 'Deleted Items', 'Archive', 'Junk Email'];
  const idx = order.indexOf(name);
  return idx >= 0 ? idx : 100;
}

export function MailboxSidebar({ mailboxes, selectedMailbox, onSelectMailbox, folders, selectedFolderId, onSelectFolder, onCompose }) {
  // Sort: well-known folders first, then alphabetical
  const sortedFolders = [...folders]
    .filter(f => f.totalItemCount > 0 || ['Inbox', 'Drafts', 'Sent Items', 'Deleted Items'].includes(f.displayName))
    .sort((a, b) => {
      const oa = getFolderOrder(a.displayName);
      const ob = getFolderOrder(b.displayName);
      if (oa !== ob) return oa - ob;
      return a.displayName.localeCompare(b.displayName);
    });

  return (
    <div className="w-56 xl:w-64 border-r border-gray-200 dark:border-gray-700 flex flex-col bg-gray-50 dark:bg-gray-800/50 flex-shrink-0">
      {/* Folders + Compose */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
        {/* Compose — same style as folder items */}
        <button
          onClick={onCompose}
          className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-sm transition-colors text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
        >
          <PenSquare className="w-4 h-4 flex-shrink-0" />
          <span className="flex-1 text-left">Compose</span>
        </button>

        <div className="my-1.5 border-t border-gray-200 dark:border-gray-700" />

        {sortedFolders.map(folder => {
          const Icon = getFolderIcon(folder.displayName);
          const isActive = selectedFolderId === folder.id || (selectedFolderId === 'inbox' && folder.displayName === 'Inbox');
          const folderId = folder.displayName === 'Inbox' && selectedFolderId === 'inbox' ? 'inbox' : folder.id;

          return (
            <button
              key={folder.id}
              onClick={() => onSelectFolder(folder.id)}
              className={clsx(
                'w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-sm transition-colors',
                isActive
                  ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-medium'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              )}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span className="flex-1 text-left truncate">{folder.displayName}</span>
              {folder.unreadItemCount > 0 && (
                <span className="text-xs font-semibold bg-blue-600 text-white rounded-full px-1.5 py-0.5 min-w-[20px] text-center">
                  {folder.unreadItemCount > 99 ? '99+' : folder.unreadItemCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
