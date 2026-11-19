-- MySQL dump 10.13  Distrib 8.0.31, for Win64 (x86_64)
--
-- Host: localhost    Database: ilhbs_prod_db
-- ------------------------------------------------------
-- Server version	8.0.31

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `ctpfrm`
--

DROP TABLE IF EXISTS `ctpfrm`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ctpfrm` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `opertr` bigint unsigned NOT NULL COMMENT 'Inline Staff',
  `supvsr` bigint unsigned NOT NULL COMMENT 'Shift Incharge',
  `ctpdte` timestamp NULL DEFAULT NULL COMMENT 'Date Time',
  `termnl` bigint unsigned NOT NULL COMMENT 'Incident Report Terminal',
  `lcntab` bigint unsigned NOT NULL COMMENT 'Incident Report Terminal Location',
  `eqptyp` tinyint DEFAULT NULL COMMENT '0=> Down To Top Beamer, 1=>Top to Down Beamer,2 =>Side Beamer',
  `eqpmdl` bigint unsigned NOT NULL COMMENT 'Equipment Model Number',
  `eqpnum` bigint unsigned NOT NULL COMMENT 'Equipment Serial Number',
  `xraytst` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'X-Ray machines display test numbers',
  `testrs1` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Test Result 1',
  `testrs3` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Test Result 3',
  `testrs4` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Test Result 4',
  `testrs5` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Test Result 5',
  `testrs6` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Test Result 6',
  `remark` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Remark',
  `isvrfy` tinyint NOT NULL DEFAULT '0' COMMENT 'Is CTP Form Verified',
  `vrfyby` bigint unsigned DEFAULT NULL,
  `vrfyat` timestamp NULL DEFAULT NULL COMMENT 'Verified At',
  `cretby` bigint unsigned NOT NULL,
  `mdfyby` bigint unsigned NOT NULL,
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `archive_cycle` int DEFAULT '0',
  PRIMARY KEY (`uniqid`),
  KEY `ctpfrm_termnl_foreign` (`termnl`),
  KEY `ctpfrm_lcntab_foreign` (`lcntab`),
  KEY `ctpfrm_eqpmdl_foreign` (`eqpmdl`),
  KEY `ctpfrm_eqpnum_foreign` (`eqpnum`),
  KEY `ctpfrm_supvsr_foreign` (`supvsr`),
  KEY `ctpfrm_opertr_foreign` (`opertr`),
  KEY `ctpfrm_vrfyby_foreign` (`vrfyby`),
  CONSTRAINT `ctpfrm_eqpmdl_foreign` FOREIGN KEY (`eqpmdl`) REFERENCES `eqptyp` (`uniqid`),
  CONSTRAINT `ctpfrm_eqpnum_foreign` FOREIGN KEY (`eqpnum`) REFERENCES `eqplst` (`uniqid`),
  CONSTRAINT `ctpfrm_lcntab_foreign` FOREIGN KEY (`lcntab`) REFERENCES `lcntab` (`uniqid`),
  CONSTRAINT `ctpfrm_opertr_foreign` FOREIGN KEY (`opertr`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `ctpfrm_supvsr_foreign` FOREIGN KEY (`supvsr`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `ctpfrm_termnl_foreign` FOREIGN KEY (`termnl`) REFERENCES `termnl` (`uniqid`),
  CONSTRAINT `ctpfrm_vrfyby_foreign` FOREIGN KEY (`vrfyby`) REFERENCES `usrtab` (`uniqid`)
) ENGINE=InnoDB AUTO_INCREMENT=68206 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:20:23
