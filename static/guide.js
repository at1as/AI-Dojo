import { $$, copy } from './site.js';

for (const item of $$('.principle')) {
    item.querySelector('button').onclick = () => copy(item.querySelector('blockquote').textContent);
}
