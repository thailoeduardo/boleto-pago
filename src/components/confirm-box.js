// Diálogo de confirmação global
import Alpine from 'alpinejs';
import { refreshIcons } from '../utils/icons.js';

Alpine.data('confirmBox', () => ({
  get open() {
    return this.$store.ui.confirmOpen;
  },
  get state() {
    return this.$store.ui.confirmState;
  },

  init() {
    this.$watch('open', (v) => {
      const d = this.$el;
      if (v) {
        if (typeof d.showModal === 'function') d.showModal();
        this.$nextTick(refreshIcons);
      } else if (typeof d.close === 'function') {
        d.close();
      }
    });
  },

  resolve(value) {
    const resolve = this.$store.ui.confirmResolve;
    this.$store.ui.confirmOpen = false;
    this.$store.ui.confirmState = null;
    this.$store.ui.confirmResolve = null;
    if (resolve) resolve(value);
  },
}));
