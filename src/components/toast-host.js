// Host de toasts — usa a store global de UI (sem lógica própria)
import Alpine from 'alpinejs';
import { refreshIcons } from '../utils/icons.js';

Alpine.data('toastHost', () => ({
  init() {
    this.$watch('$store.ui.toasts', () => {
      this.$nextTick(refreshIcons);
    });
  },
}));
