import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Plus, Edit2, Trash2, Eye, EyeOff, Search, ChevronRight } from 'lucide-react';
import { kbApi } from '../api/kb';
import { queryKeys } from '../utils/queryKeys';
import { Modal } from '../components/shared/Modal';
import { PageLoader } from '../components/shared/LoadingSpinner';
import { useAuth } from '../auth/AuthProvider';
import toast from 'react-hot-toast';

export function KnowledgeBasePage() {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedArticle, setSelectedArticle] = useState(null);
  const [showArticleForm, setShowArticleForm] = useState(false);
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [editArticle, setEditArticle] = useState(null);
  const [search, setSearch] = useState('');
  const [articleForm, setArticleForm] = useState({ title: '', content: '', category_id: '', is_published: false });
  const [categoryForm, setCategoryForm] = useState({ name: '', description: '' });

  const { data: categories = [], isLoading: catsLoading } = useQuery({
    queryKey: queryKeys.kb.categories(),
    queryFn: kbApi.listCategories,
  });

  const articleParams = {
    ...(selectedCategory ? { category_id: selectedCategory.id } : {}),
    ...(search ? { q: search } : {}),
  };

  const { data: articles = [], isLoading: articlesLoading } = useQuery({
    queryKey: queryKeys.kb.articles(articleParams),
    queryFn: () => kbApi.listArticles(articleParams),
  });

  const createArticleMut = useMutation({
    mutationFn: kbApi.createArticle,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.kb.all });
      toast.success('Article created');
      setShowArticleForm(false);
      setArticleForm({ title: '', content: '', category_id: '', is_published: false });
    },
    onError: (e) => toast.error(e.message),
  });

  const updateArticleMut = useMutation({
    mutationFn: ({ id, ...data }) => kbApi.updateArticle(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.kb.all });
      toast.success('Article updated');
      setEditArticle(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteArticleMut = useMutation({
    mutationFn: kbApi.deleteArticle,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.kb.all }); toast.success('Article deleted'); },
    onError: (e) => toast.error(e.message),
  });

  const createCategoryMut = useMutation({
    mutationFn: kbApi.createCategory,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.kb.all });
      toast.success('Category created');
      setShowCategoryForm(false);
      setCategoryForm({ name: '', description: '' });
    },
    onError: (e) => toast.error(e.message),
  });

  const openEditArticle = (article) => {
    setArticleForm({ title: article.title, content: article.content, category_id: article.category_id || '', is_published: article.is_published });
    setEditArticle(article);
  };

  useEffect(() => {
    const handleCategory = () => setShowCategoryForm(true);
    const handleArticle = () => setShowArticleForm(true);
    window.addEventListener('open-add-category', handleCategory);
    window.addEventListener('open-add-article', handleArticle);
    return () => {
      window.removeEventListener('open-add-category', handleCategory);
      window.removeEventListener('open-add-article', handleArticle);
    };
  }, []);

  if (selectedArticle) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <button onClick={() => setSelectedArticle(null)} className="btn-ghost text-sm mb-4 flex items-center gap-1">
          ← Back
        </button>
        <div className="card p-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <span className="text-xs text-gray-400">{selectedArticle.category_name}</span>
              <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100 mt-1">{selectedArticle.title}</h1>
              <p className="text-xs text-gray-400 mt-1">By {selectedArticle.author_name} · {new Date(selectedArticle.created_at).toLocaleDateString()}</p>
            </div>
            {!selectedArticle.is_published && (
              <span className="badge bg-yellow-50 text-yellow-700">Draft</span>
            )}
          </div>
          <div className="prose prose-sm max-w-none text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
            {selectedArticle.content}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex gap-6">
        {/* Categories sidebar */}
        <div className="w-56 flex-shrink-0">
          <div className="card overflow-hidden">
            {catsLoading ? <PageLoader /> : (
              <>
                <button
                  onClick={() => setSelectedCategory(null)}
                  className={`w-full text-left px-4 py-2.5 text-sm font-medium flex items-center justify-between ${!selectedCategory ? 'bg-blue-50 text-blue-700' : 'text-gray-700 hover:bg-gray-50'}`}
                >
                  All Articles
                  <span className="text-xs text-gray-400">{articles.length}</span>
                </button>
                {categories.map(cat => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat)}
                    className={`w-full text-left px-4 py-2.5 text-sm flex items-center justify-between border-t border-gray-100 ${selectedCategory?.id === cat.id ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                  >
                    <span className="truncate">{cat.name}</span>
                    <span className="text-xs text-gray-400 flex-shrink-0 ml-1">{cat.article_count}</span>
                  </button>
                ))}
                {categories.length === 0 && (
                  <p className="px-4 py-3 text-xs text-gray-400">No categories yet</p>
                )}
              </>
            )}
          </div>
        </div>

        {/* Article list */}
        <div className="flex-1">
          {/* Search */}
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              className="input pl-9"
              placeholder="Search articles..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div className="card overflow-hidden">
            {articlesLoading ? <PageLoader /> : articles.length === 0 ? (
              <div className="p-12 text-center">
                <BookOpen className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                <p className="text-sm text-gray-400">No articles found</p>
                {isAdmin && (
                  <button onClick={() => setShowArticleForm(true)} className="btn-primary mt-3 text-sm">
                    <Plus className="w-4 h-4" /> Write first article
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-700">
                {articles.map(article => (
                  <div key={article.id} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-750">
                    <div className="flex-1 min-w-0">
                      <button
                        onClick={() => setSelectedArticle(article)}
                        className="text-sm font-medium text-gray-900 dark:text-gray-100 hover:text-blue-600 text-left"
                      >
                        {article.title}
                      </button>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-gray-400">{article.category_name || 'Uncategorized'}</span>
                        {!article.is_published && <span className="badge bg-yellow-50 text-yellow-600 text-xs">Draft</span>}
                        <span className="text-xs text-gray-300">{article.view_count} views</span>
                      </div>
                    </div>
                    {isAdmin && (
                      <div className="flex items-center gap-1">
                        <button onClick={() => openEditArticle(article)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => deleteArticleMut.mutate(article.id)} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* New Article Modal */}
      <Modal isOpen={showArticleForm || !!editArticle} onClose={() => { setShowArticleForm(false); setEditArticle(null); }} title={editArticle ? 'Edit Article' : 'New Article'} size="lg">
        <form onSubmit={(e) => { e.preventDefault(); editArticle ? updateArticleMut.mutate({ id: editArticle.id, ...articleForm }) : createArticleMut.mutate(articleForm); }} className="space-y-3">
          <div>
            <label className="label">Title *</label>
            <input className="input" required value={articleForm.title} onChange={e => setArticleForm(p => ({ ...p, title: e.target.value }))} />
          </div>
          <div>
            <label className="label">Category</label>
            <select className="input" value={articleForm.category_id} onChange={e => setArticleForm(p => ({ ...p, category_id: e.target.value }))}>
              <option value="">Uncategorized</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Content *</label>
            <textarea className="input font-mono" rows={10} required value={articleForm.content} onChange={e => setArticleForm(p => ({ ...p, content: e.target.value }))} placeholder="Write your article here..." />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="kb-published" checked={articleForm.is_published} onChange={e => setArticleForm(p => ({ ...p, is_published: e.target.checked }))} className="h-4 w-4 rounded text-blue-600" />
            <label htmlFor="kb-published" className="text-sm text-gray-700 dark:text-gray-300">Published (visible to all agents)</label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setShowArticleForm(false); setEditArticle(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editArticle ? 'Save' : 'Create'}</button>
          </div>
        </form>
      </Modal>

      {/* New Category Modal */}
      <Modal isOpen={showCategoryForm} onClose={() => setShowCategoryForm(false)} title="New Category" size="sm">
        <form onSubmit={(e) => { e.preventDefault(); createCategoryMut.mutate(categoryForm); }} className="space-y-3">
          <div>
            <label className="label">Name *</label>
            <input className="input" required value={categoryForm.name} onChange={e => setCategoryForm(p => ({ ...p, name: e.target.value }))} />
          </div>
          <div>
            <label className="label">Description</label>
            <input className="input" value={categoryForm.description} onChange={e => setCategoryForm(p => ({ ...p, description: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowCategoryForm(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
