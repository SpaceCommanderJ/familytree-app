import { useEffect } from 'react';
import { useTreeStore } from '../store/treeStore';

const SHOW_MS = 8000;
const SHOW_BRIEFLY_MS = 4000;

export function NoticeBar() {
  const notice = useTreeStore((state) => state.notice);
  const { setNotice } = useTreeStore.getState();

  useEffect(() => {
    if (!notice || notice.isProblem) return;
    const timer = setTimeout(() => setNotice(null), notice.isBrief ? SHOW_BRIEFLY_MS : SHOW_MS);
    return () => clearTimeout(timer);
  }, [notice, setNotice]);

  if (!notice) return null;
  return (
    <div className={notice.isProblem ? 'notice problem' : 'notice'} role={notice.isProblem ? 'alert' : 'status'}>
      {notice.text}
      <button type="button" className="button close" aria-label="Close message" onClick={() => setNotice(null)}>
        ✕
      </button>
    </div>
  );
}
