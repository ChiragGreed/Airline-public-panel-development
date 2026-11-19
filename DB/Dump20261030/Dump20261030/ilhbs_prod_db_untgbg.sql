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
-- Table structure for table `untgbg`
--

DROP TABLE IF EXISTS `untgbg`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `untgbg` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `imgpth` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `clmalr` bigint unsigned DEFAULT NULL,
  `bagclr` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `bagtyp` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `usrlcn` bigint unsigned NOT NULL,
  `status` tinyint unsigned NOT NULL DEFAULT '0',
  `cretby` bigint unsigned NOT NULL,
  `mdfyby` bigint unsigned NOT NULL,
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `hndnme` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Handover Name',
  `hndpic` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Handover PIC',
  `itmfnd` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `remark` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `archive_cycle` int DEFAULT '0',
  PRIMARY KEY (`uniqid`),
  KEY `untgbg_clmalr_foreign` (`clmalr`),
  KEY `untgbg_usrlcn_foreign` (`usrlcn`),
  KEY `untgbg_cretby_foreign` (`cretby`),
  KEY `untgbg_mdfyby_foreign` (`mdfyby`),
  CONSTRAINT `untgbg_clmalr_foreign` FOREIGN KEY (`clmalr`) REFERENCES `airlin` (`uniqid`),
  CONSTRAINT `untgbg_cretby_foreign` FOREIGN KEY (`cretby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `untgbg_mdfyby_foreign` FOREIGN KEY (`mdfyby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `untgbg_usrlcn_foreign` FOREIGN KEY (`usrlcn`) REFERENCES `lcntab` (`uniqid`)
) ENGINE=InnoDB AUTO_INCREMENT=6801 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:20:19
