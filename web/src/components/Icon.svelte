<script lang="ts">
  interface Props {
    name: string;
    size?: 'sm' | 'md' | 'lg';
    spin?: boolean;
  }

  let { name, size = 'md', spin = false }: Props = $props();
</script>

<svg
  class={`icon${size === 'sm' ? ' icon--sm' : ''}${size === 'lg' ? ' icon--lg' : ''}${spin ? ' icon--spin' : ''}`}
  aria-hidden="true"
>
  <use href={'#i-' + name}></use>
</svg>
