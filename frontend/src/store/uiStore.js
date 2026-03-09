import { create } from 'zustand';

const savedTheme = localStorage.getItem('theme') || 'midnight';
if (savedTheme === 'midnight') document.documentElement.classList.add('dark');

const isMobile = () => typeof window !== 'undefined' && window.innerWidth < 768;

export const useUiStore = create((set) => ({
  sidebarOpen: !isMobile(),
  mobileSidebarOpen: false,
  toggleSidebar: () => set((s) => {
    if (isMobile()) return { mobileSidebarOpen: !s.mobileSidebarOpen };
    return { sidebarOpen: !s.sidebarOpen };
  }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),

  activeModal: null,
  modalData: null,
  openModal: (name, data = null) => set({ activeModal: name, modalData: data }),
  closeModal: () => set({ activeModal: null, modalData: null }),

  pageSubtitle: null,
  setPageSubtitle: (subtitle) => set({ pageSubtitle: subtitle }),

  mailSearchQuery: '',
  setMailSearchQuery: (q) => set({ mailSearchQuery: q }),

  theme: savedTheme,
  setTheme: (theme) => {
    localStorage.setItem('theme', theme);
    if (theme === 'midnight') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    set({ theme });
  },
}));
