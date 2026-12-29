<script lang="ts">
  import { parseClipboardLinks } from '../lib/links';
  import { t } from '../lib/strings';

  interface Props {
    title: string;
    text: string;
    url: string;
    onResolve: (prefill: string) => void;
  }

  let { title, text, url, onResolve }: Props = $props();

  let resolved = false;

  function firstValidLink(candidates: string[]): string {
    for (const candidate of candidates) {
      if (candidate === '') continue;
      const valid = parseClipboardLinks(candidate);
      if (valid !== null) return valid;
    }
    return '';
  }

  $effect(() => {
    const candidates = [url, text, title];
    if (resolved) return;
    resolved = true;
    onResolve(firstValidLink(candidates));
  });
</script>

<p class="page__intro">{t('add.fromShare')}</p>
