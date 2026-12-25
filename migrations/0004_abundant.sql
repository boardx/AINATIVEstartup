-- Primary cohort attribution takes priority over the date of a press roundup.
UPDATE memberships SET year=2024,batch='F24',source='https://www.ycombinator.com/companies/abundant',checked='2026-12-25'
WHERE domain='abundant.ai' AND program='Y Combinator (YC)' AND year=2025 AND batch='W25'
AND source='https://techcrunch.com/2025/03/13/10-startups-to-watch-from-y-combinators-w25-demo-day/'
AND NOT EXISTS (SELECT 1 FROM memberships WHERE domain='abundant.ai' AND program='Y Combinator (YC)' AND year=2024 AND batch='F24');
