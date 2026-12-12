import unittest
from report import compare, wilson

class TrialReport(unittest.TestCase):
    def test_one_click_is_inconclusive(self):
        self.assertEqual(compare([True], [])['decision'], 'collect')
        self.assertLess(wilson(1, 1)[0], .3)

    def test_positive_and_flat_trials(self):
        control = [True]*30 + [False]*70
        for clicks, expected in [(51, 'candidate'), (31, 'retain')]:
            result = compare(control, [True]*clicks + [False]*(100-clicks))
            self.assertEqual(result['decision'], expected)
            self.assertEqual(result['difference_pp'], clicks-30)

    def test_freezes_first_hundred(self):
        self.assertEqual(compare([False]*100, [False]*100+[True]*100)['difference_pp'], 0)
