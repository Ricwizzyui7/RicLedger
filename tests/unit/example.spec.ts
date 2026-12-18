import { mount } from '@vue/test-utils';
import { describe, expect, test } from 'vitest';

import HomePage from '@/views/HomePage.vue';

describe('HomePage.vue', () => {
  test('renders the Accounts screen', () => {
    const wrapper = mount(HomePage);
    expect(wrapper.get('[role="heading"][aria-level="1"]').text()).toBe('Accounts');
    expect(wrapper.text()).toContain('Loading your accounts');
  });
});
