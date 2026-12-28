// Decides before anything is drawn: the home page for visitors, the library for people already signed in.
{ let who = null; try { who = localStorage.getItem('marge:who'); } catch {}
  document.documentElement.className = who ? 'in' : location.search === '?in' ? 'wait' : 'out'; }
