-- ==============================================================================
-- SI Sheet - Test Suite: admin_import_catalog Atomicity, Optional Lab, & Dedupe
-- File: supabase/tests/admin_import_atomic.test.sql
-- ==============================================================================

do $$
declare
  v_test_topic text := 'TestAtomicTopic999';
  v_test_url_1 text := 'https://example.com/problems/atomic-rollback-test-1';
  v_test_url_2 text := 'https://example.com/problems/atomic-rollback-test-2';
  v_test_url_3 text := 'https://leetcode.com/problems/atomic-optional-lab-test/';
  v_test_url_3_variant text := 'https://www.leetcode.com/problems/atomic-optional-lab-test/description/?envType=daily';
  v_test_url_4 text := 'https://example.com/problems/atomic-title-dedupe-mirror';
  v_test_url_5 text := 'https://hive.smartinterviews.in/contests/smart-interviews-primary/problems/atomic-si-test';
  v_test_url_5_variant text := 'https://hive.smartinterviews.in/contests/smart-interviews-primary/problems/atomic-si-test/?tab=submissions';
  v_count_problems integer;
  v_count_topics integer;
  v_count_lab_problems integer;
  v_error_occurred boolean := false;
  v_error_message text := '';
  v_result jsonb;
  v_prob_3_id uuid;
begin
  raise notice '==================================================';
  raise notice 'RUNNING TEST 1: All-or-Nothing Rollback Verification';
  raise notice '==================================================';

  -- Clean up any leftover test data
  delete from public.problems where url in (v_test_url_1, v_test_url_2, v_test_url_3, v_test_url_3_variant, v_test_url_4, v_test_url_5, v_test_url_5_variant);
  delete from public.topics where name = v_test_topic;

  -- Scenario A: Batch with 1 valid candidate and 1 failing candidate
  begin
    perform public.admin_import_catalog(
      jsonb_build_object(
        'candidates', jsonb_build_array(
          jsonb_build_object(
            'action', 'new',
            'title', 'Atomic Candidate 1',
            'url', v_test_url_1,
            'platform', 'LeetCode',
            'topics', jsonb_build_array(v_test_topic),
            'labDates', jsonb_build_array('21 Sep 2026')
          ),
          jsonb_build_object(
            'action', 'new',
            'title', 'Atomic Candidate 2 (Forced Failure)',
            'url', v_test_url_2,
            'platform', 'LeetCode',
            'topics', jsonb_build_array(v_test_topic),
            'labDates', jsonb_build_array('invalid-not-a-real-date')
          )
        )
      )
    );
  exception when others then
    v_error_occurred := true;
    v_error_message := SQLERRM;
    raise notice 'Caught expected exception: %', v_error_message;
  end;

  if not v_error_occurred then
    raise exception 'TEST 1 FAILED: Expected an exception due to invalid candidate date, but none occurred!';
  end if;

  select count(*) into v_count_problems from public.problems where url in (v_test_url_1, v_test_url_2);
  select count(*) into v_count_topics from public.topics where name = v_test_topic;

  if v_count_problems <> 0 then
    raise exception 'TEST 1 FAILED: Candidate 1 was found in problems table! Rollback failed. Count = %', v_count_problems;
  end if;

  if v_count_topics <> 0 then
    raise exception 'TEST 1 FAILED: Topic was found in topics table! Rollback failed. Count = %', v_count_topics;
  end if;

  raise notice 'SUCCESS: Rollback verified!';

  raise notice '==================================================';
  raise notice 'RUNNING TEST 2: Successful Multi-Mutation Commit';
  raise notice '==================================================';

  v_result := public.admin_import_catalog(
    jsonb_build_object(
      'candidates', jsonb_build_array(
        jsonb_build_object(
          'action', 'new',
          'title', 'Atomic Candidate 1',
          'url', v_test_url_1,
          'platform', 'LeetCode',
          'topics', jsonb_build_array(v_test_topic),
          'labDates', jsonb_build_array('21 Sep 2026')
        ),
        jsonb_build_object(
          'action', 'new',
          'title', 'Atomic Candidate 2',
          'url', v_test_url_2,
          'platform', 'LeetCode',
          'topics', jsonb_build_array(v_test_topic),
          'labDates', jsonb_build_array('21 Sep 2026')
        )
      )
    )
  );

  raise notice 'RPC result: %', v_result;

  select count(*) into v_count_problems from public.problems where url in (v_test_url_1, v_test_url_2);
  select count(*) into v_count_topics from public.topics where name = v_test_topic;

  if v_count_problems <> 2 then
    raise exception 'TEST 2 FAILED: Expected 2 problems, found %', v_count_problems;
  end if;

  if v_count_topics <> 1 then
    raise exception 'TEST 2 FAILED: Expected 1 topic, found %', v_count_topics;
  end if;

  raise notice '==================================================';
  raise notice 'RUNNING TEST 3: Optional Lab Date & Mixed Dedupe';
  raise notice '==================================================';

  -- Import:
  --  1. New problem with empty labDates -> added=1, 0 lab_problems
  --  2. Intra-batch duplicate via canonical URL variant with no lab -> skipped=1
  --  3. Existing problem (Candidate 1) with no lab -> skipped=1, title preserved
  --  4. Existing problem via normalized (title, platform) with new lab -> updated=1, lab_associations_created=1
  --  5. Existing problem with same already-assigned lab -> skipped=1
  v_result := public.admin_import_catalog(
    jsonb_build_object(
      'candidates', jsonb_build_array(
        jsonb_build_object(
          'action', 'new',
          'title', 'Atomic Optional Lab Test',
          'url', v_test_url_3,
          'platform', 'LeetCode',
          'topics', jsonb_build_array(v_test_topic),
          'labDates', jsonb_build_array()
        ),
        jsonb_build_object(
          'action', 'new',
          'title', 'Atomic Optional Lab Test Duplicate',
          'url', v_test_url_3_variant,
          'platform', 'LeetCode',
          'topics', jsonb_build_array(v_test_topic),
          'labDates', jsonb_build_array()
        ),
        jsonb_build_object(
          'action', 'new',
          'title', 'Atomic Candidate 1 (Should Not Overwrite)',
          'url', v_test_url_1,
          'platform', 'LeetCode',
          'topics', jsonb_build_array(v_test_topic),
          'labDates', jsonb_build_array()
        ),
        jsonb_build_object(
          'action', 'new',
          'title', 'atomic candidate 1',
          'url', v_test_url_4,
          'platform', 'leetcode',
          'topics', jsonb_build_array(v_test_topic),
          'labDates', jsonb_build_array('22 Sep 2026')
        ),
        jsonb_build_object(
          'action', 'new',
          'title', 'Atomic SI Test',
          'url', v_test_url_5,
          'platform', 'Smart Interviews',
          'topics', jsonb_build_array(v_test_topic),
          'labDates', jsonb_build_array()
        ),
        jsonb_build_object(
          'action', 'new',
          'title', 'Atomic SI Test Duplicate',
          'url', v_test_url_5_variant,
          'platform', 'Smart Interviews',
          'topics', jsonb_build_array(v_test_topic),
          'labDates', jsonb_build_array()
        ),
        jsonb_build_object(
          'action', 'add-lab-date',
          'title', 'Atomic Candidate 1',
          'url', v_test_url_1,
          'platform', 'LeetCode',
          'topics', jsonb_build_array(v_test_topic),
          'labDates', jsonb_build_array('21 Sep 2026')
        )
      )
    )
  );

  raise notice 'TEST 3 RPC result: %', v_result;

  if (v_result->>'added')::integer <> 2 then
    raise exception 'TEST 3 FAILED: Expected added=2, got %', v_result->>'added';
  end if;
  if (v_result->>'updated')::integer <> 1 then
    raise exception 'TEST 3 FAILED: Expected updated=1, got %', v_result->>'updated';
  end if;
  if (v_result->>'skipped')::integer <> 4 then
    raise exception 'TEST 3 FAILED: Expected skipped=4, got %', v_result->>'skipped';
  end if;
  if (v_result->>'lab_associations_created')::integer <> 1 then
    raise exception 'TEST 3 FAILED: Expected lab_associations_created=1, got %', v_result->>'lab_associations_created';
  end if;

  select id into v_prob_3_id from public.problems where url = v_test_url_3;
  select count(*) into v_count_lab_problems from public.lab_problems where problem_id = v_prob_3_id;
  if v_count_lab_problems <> 0 then
    raise exception 'TEST 3 FAILED: Expected 0 lab_problems for lab-less problem, got %', v_count_lab_problems;
  end if;

  -- Cleanup test data
  delete from public.problems where url in (v_test_url_1, v_test_url_2, v_test_url_3, v_test_url_3_variant, v_test_url_4, v_test_url_5, v_test_url_5_variant);
  delete from public.labs where lab_date in ('2026-09-21', '2026-09-22')
    and not exists (select 1 from public.lab_problems lp where lp.lab_id = labs.id);
  delete from public.topics where name = v_test_topic;

  raise notice '==================================================';
  raise notice 'ALL ATOMICITY, OPTIONAL LAB & DEDUPE TESTS PASSED!';
  raise notice '==================================================';
end;
$$;
