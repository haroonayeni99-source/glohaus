-- Link existing refund/dispute journal metadata to its owned booking so these
-- adjustments are not mistaken for unadjusted retained booking proceeds.
DO $$ DECLARE ddl text; BEGIN
 SELECT pg_get_functiondef('beauty.my_business_statement(date,date)'::regprocedure) INTO ddl;
 IF strpos(ddl,'CASE WHEN t.reference_type=''booking'' THEN t.reference_id ELSE NULL END')=0 THEN RAISE EXCEPTION 'BOOKING_REFERENCE_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'CASE WHEN t.reference_type=''booking'' THEN t.reference_id ELSE NULL END','CASE WHEN t.reference_type=''booking'' THEN t.reference_id ELSE (SELECT linked.id FROM beauty.bookings linked WHERE linked.professional_id=pro AND linked.id::text=t.metadata->>''bookingId'') END');
 EXECUTE ddl;
END $$;
